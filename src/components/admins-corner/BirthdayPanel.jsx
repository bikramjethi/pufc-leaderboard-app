import { useCallback, useEffect, useMemo, useState } from "react";
import { Select } from "../ui/index.js";
import { deleteBirthdayCelebration, fetchBirthdayCelebrations, saveBirthdayCelebration } from "../../services/supabase/data";
import {
  DEFAULT_GREETING,
  MONTH_NAMES,
  daysInMonth,
  formatMonthDay,
  sortCelebrations,
  validateCelebration,
} from "../../utils/birthdays.js";

const EMPTY_FORM = { id: null, month: "1", day: "1", name: "", greeting: "", rondoMessage: "", enabled: true };

const formFromRow = (row) => ({
  id: row.id,
  month: String(row.month),
  day: String(row.day),
  name: row.player_name,
  greeting: row.greeting,
  rondoMessage: row.rondo_message,
  enabled: row.enabled,
});

/**
 * Admin tool: birthday celebrations by calendar date (month and day, no year, so they repeat every
 * year). On a date with an enabled celebration the whole site shows the greeting with confetti and
 * Rondo says the Rondo message. One celebration per date; {name} in the texts is replaced by the name
 * entered here (a nickname is fine).
 */
export const BirthdayPanel = () => {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchBirthdayCelebrations();
      if (data === null) throw new Error("birthday_celebrations is not in the database yet. Run supabase/schema.sql and rls.sql.");
      setRows(sortCelebrations(data));
    } catch (e) {
      setError(e?.message || "Could not load the birthdays.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const dayOptions = useMemo(() => Array.from({ length: daysInMonth(form.month) }, (_, i) => i + 1), [form.month]);
  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const changeMonth = (month) =>
    setForm((prev) => ({ ...prev, month, day: String(Math.min(Number(prev.day), daysInMonth(month))) }));

  const reset = () => {
    setForm(EMPTY_FORM);
    setError("");
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const month = Number(form.month);
    const day = Number(form.day);
    const problem = validateCelebration({ month, day, name: form.name });
    if (problem) return setError(problem);
    const taken = rows.find((row) => row.month === month && row.day === day && row.id !== form.id);
    if (taken) return setError(`${formatMonthDay(month, day)} already has a celebration (${taken.player_name}). Edit that one instead.`);
    setSaving(true);
    setError("");
    try {
      await saveBirthdayCelebration({ id: form.id, month, day, playerName: form.name, greeting: form.greeting, rondoMessage: form.rondoMessage, enabled: form.enabled });
      await load();
      setForm(EMPTY_FORM);
    } catch (e) {
      setError(e?.message || "Could not save the celebration.");
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const toggle = async (row) => {
    setBusyId(row.id);
    setError("");
    try {
      await saveBirthdayCelebration({
        id: row.id,
        month: row.month,
        day: row.day,
        playerName: row.player_name,
        greeting: row.greeting,
        rondoMessage: row.rondo_message,
        enabled: !row.enabled,
      });
      await load();
    } catch (e) {
      setError(e?.message || "Could not change the celebration.");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete the ${formatMonthDay(row.month, row.day)} celebration for ${row.player_name}?`)) return;
    setBusyId(row.id);
    setError("");
    try {
      await deleteBirthdayCelebration(row.id);
      if (form.id === row.id) setForm(EMPTY_FORM);
      await load();
    } catch (e) {
      setError(e?.message || "Could not delete the celebration.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>🎂 Birthdays</h3>
      <p className="player-admin-help">
        Pick a calendar date (no year, so it repeats every year). On that date, in each visitor's own time zone, the
        whole site shows the greeting with confetti and Rondo says the Rondo message. One celebration per date. Use{" "}
        <code>{"{name}"}</code> in the texts to insert the name. Leave a text empty to use the default
        ("{DEFAULT_GREETING}"); an empty Rondo message repeats the greeting.
      </p>

      <form className="player-admin-add-row" onSubmit={handleSave}>
        <Select value={form.month} onChange={(e) => changeMonth(e.target.value)} aria-label="Month">
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={index + 1}>{name}</option>
          ))}
        </Select>
        <Select value={form.day} onChange={(e) => setField("day", e.target.value)} aria-label="Day">
          {dayOptions.map((day) => (
            <option key={day} value={day}>{day}</option>
          ))}
        </Select>
        <input type="text" placeholder="Name to celebrate (a nickname is fine)" value={form.name} onChange={(e) => setField("name", e.target.value)} aria-label="Name to celebrate" />
        <input type="text" placeholder="Greeting on the site, e.g. Happy Birthday {name}!" value={form.greeting} onChange={(e) => setField("greeting", e.target.value)} aria-label="Greeting" />
        <input type="text" placeholder="What Rondo says" value={form.rondoMessage} onChange={(e) => setField("rondoMessage", e.target.value)} aria-label="Rondo message" />
        <label className="player-admin-help">
          <input type="checkbox" checked={form.enabled} onChange={(e) => setField("enabled", e.target.checked)} /> Enabled
        </label>
        <button type="submit" className="btn btn-primary" disabled={saving || loading}>
          {saving ? "Saving..." : form.id ? "💾 Update" : "➕ Add"}
        </button>
        {form.id ? (
          <button type="button" className="btn btn-secondary" onClick={reset}>Cancel edit</button>
        ) : null}
        <button type="button" className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
      </form>

      {error ? <div className="error-message">{error}</div> : null}
      {!loading && !error ? (
        <p className="player-admin-help">
          {rows.length === 0 ? "No birthdays set up yet." : `${rows.length} date${rows.length === 1 ? "" : "s"}`}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <div className="player-admin-table-wrap">
          <table className="player-admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Name</th>
                <th>Greeting</th>
                <th>Rondo says</th>
                <th>On</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{formatMonthDay(row.month, row.day)}</td>
                  <td>{row.player_name}</td>
                  <td>{row.greeting || <em>default</em>}</td>
                  <td>{row.rondo_message || <em>same as greeting</em>}</td>
                  <td>
                    <input type="checkbox" checked={row.enabled} disabled={busyId === row.id} onChange={() => toggle(row)} aria-label={`Enabled for ${formatMonthDay(row.month, row.day)}`} />
                  </td>
                  <td>
                    <button className="btn btn-secondary" onClick={() => setForm(formFromRow(row))} disabled={busyId === row.id}>Edit</button>{" "}
                    <button className="btn btn-secondary" onClick={() => remove(row)} disabled={busyId === row.id} aria-label={`Delete ${formatMonthDay(row.month, row.day)}`}>🗑️</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
};
