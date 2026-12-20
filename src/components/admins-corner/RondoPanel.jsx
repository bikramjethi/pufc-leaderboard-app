import { useCallback, useEffect, useState } from "react";
import {
  addRondoSuggestion,
  deleteRondoSuggestion,
  fetchRondoSettings,
  fetchRondoSuggestions,
  saveRondoGreeting,
  saveRondoThemeTip,
  saveRondoTipGap,
  updateRondoSuggestion,
} from "../../services/supabase/data";
import { APP_TAB_IDS, APP_TAB_LABELS } from "../../navigation/app-tab-ids.js";
import {
  DEFAULT_RONDO_GREETING,
  DEFAULT_THEME_TIP,
  DEFAULT_TIP_GAP_SECONDS,
  RONDO_GREETING_MAX,
  RONDO_MESSAGE_MAX,
  TIP_GAP_SECONDS_MAX,
  TIP_GAP_SECONDS_MIN,
  parseTipGapSeconds,
  toCanonicalLink,
  validateGreeting,
  validateTipGapSeconds,
  validateSuggestion,
  validateThemeTip,
} from "../../utils/rondo.js";

const TAB_LIST_ID = "rondo-tab-links";

const TabLinkOptions = () => (
  <datalist id={TAB_LIST_ID}>
    {APP_TAB_IDS.map((id) => (
      <option key={id} value={`?tab=${id}`}>
        {APP_TAB_LABELS[id]}
      </option>
    ))}
  </datalist>
);

const EMPTY_DRAFT = { message: "", url: "" };

/** One saved tip: edit the two fields, save when changed, or delete it. */
const TipRow = ({ tip, onSaved, onDeleted, onError }) => {
  const [draft, setDraft] = useState({ message: tip.message, url: tip.url });
  const [busy, setBusy] = useState(false);
  const dirty = draft.message !== tip.message || draft.url !== tip.url;

  const save = async () => {
    const problem = validateSuggestion(draft);
    if (problem) return onError(problem);
    setBusy(true);
    onError("");
    const next = { message: draft.message.trim(), url: toCanonicalLink(draft.url) };
    try {
      await updateRondoSuggestion(tip.id, next);
      onSaved({ ...tip, ...next });
      setDraft(next);
    } catch (e) {
      onError(e?.message || "Could not save this tip.");
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const remove = async () => {
    if (!window.confirm("Delete this tip? Rondo will stop saying it.")) return;
    setBusy(true);
    onError("");
    try {
      await deleteRondoSuggestion(tip.id);
      onDeleted(tip.id);
    } catch (e) {
      onError(e?.message || "Could not delete this tip.");
      setBusy(false);
    }
  };

  return (
    <tr className={dirty ? "player-admin-row-dirty" : ""}>
      <td>
        <input
          type="text"
          value={draft.message}
          maxLength={RONDO_MESSAGE_MAX}
          onChange={(e) => setDraft((d) => ({ ...d, message: e.target.value }))}
          aria-label="What Rondo says"
        />
      </td>
      <td>
        <input
          type="text"
          list={TAB_LIST_ID}
          value={draft.url}
          onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))}
          aria-label="Page it opens"
        />
      </td>
      <td>
        <button className="btn btn-primary" onClick={save} disabled={busy || !dirty}>
          Save
        </button>{" "}
        <button className="btn btn-secondary" onClick={remove} disabled={busy} aria-label="Delete tip">
          🗑️
        </button>
      </td>
    </tr>
  );
};

/** Rondo's first words each visit. Empty and saved means "use the built-in hello". */
const GreetingEditor = () => {
  const [saved, setSaved] = useState("");
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then(({ greeting }) => {
        if (cancelled) return;
        setSaved(greeting ?? "");
        setText(greeting ?? "");
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the hello." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next) => {
    const problem = validateGreeting(next);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoGreeting(next);
      setSaved(next.trim());
      setText(next.trim());
      setMessage({ kind: "info", text: next.trim() ? "Saved." : "Reset to the built-in hello." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the hello." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>👋 First hello</strong>
      <p className="player-admin-help">
        What Rondo says first on each visit. <code>{"{name}"}</code> becomes the member's first name
        ("mate" for a visitor). Leave it empty and save to go back to the built-in hello.
      </p>
      <textarea
        rows={3}
        value={text}
        maxLength={RONDO_GREETING_MAX}
        placeholder={DEFAULT_RONDO_GREETING}
        disabled={!loaded}
        onChange={(e) => setText(e.target.value)}
        aria-label="Rondo's first hello"
      />
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => save(text)} disabled={busy || !loaded || text.trim() === saved}>
          {busy ? "Saving..." : "Save hello"}
        </button>
        <button className="btn btn-secondary" onClick={() => save("")} disabled={busy || !loaded || !saved}>
          Reset to built-in
        </button>
        <span className="player-admin-help">{text.length}/{RONDO_GREETING_MAX}</span>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};

/** How long Rondo waits between tips. Reset goes back to the built-in gap. */
const TipGapEditor = () => {
  const [saved, setSaved] = useState(DEFAULT_TIP_GAP_SECONDS);
  const [value, setValue] = useState(String(DEFAULT_TIP_GAP_SECONDS));
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then(({ tipGapSeconds }) => {
        if (cancelled) return;
        const current = tipGapSeconds ?? DEFAULT_TIP_GAP_SECONDS;
        setSaved(current);
        setValue(String(current));
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the gap." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (raw) => {
    const problem = validateTipGapSeconds(raw);
    if (problem) return setMessage({ kind: "error", text: problem });
    const seconds = parseTipGapSeconds(raw);
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoTipGap(seconds === DEFAULT_TIP_GAP_SECONDS ? null : seconds);
      setSaved(seconds);
      setValue(String(seconds));
      setMessage({ kind: "info", text: `Saved. Rondo waits ${seconds} seconds between tips.` });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the gap." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>⏱️ Time between tips</strong>
      <p className="player-admin-help">
        Seconds Rondo waits after a bubble closes before showing the next tip ({TIP_GAP_SECONDS_MIN} to{" "}
        {TIP_GAP_SECONDS_MAX}, built-in {DEFAULT_TIP_GAP_SECONDS}). Bubbles stay on screen for about 14 seconds, so
        the real time between tips is a bit longer.
      </p>
      <div className="player-admin-toolbar">
        <input
          type="number"
          min={TIP_GAP_SECONDS_MIN}
          max={TIP_GAP_SECONDS_MAX}
          step={1}
          value={value}
          disabled={!loaded}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Seconds between Rondo's tips"
          style={{ width: "7rem" }}
        />
        <span className="player-admin-help">seconds</span>
        <button className="btn btn-primary" onClick={() => save(value)} disabled={busy || !loaded || value === String(saved)}>
          {busy ? "Saving..." : "Save gap"}
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => save(String(DEFAULT_TIP_GAP_SECONDS))}
          disabled={busy || !loaded || saved === DEFAULT_TIP_GAP_SECONDS}
        >
          Reset to {DEFAULT_TIP_GAP_SECONDS}
        </button>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};

/** The light/dark mode tip: not a page link, tapping it flips the theme, so it lives here and not in the table. */
const ThemeTipEditor = () => {
  const [saved, setSaved] = useState({ text: "", enabled: true });
  const [text, setText] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then(({ themeTip, themeTipEnabled }) => {
        if (cancelled) return;
        setSaved({ text: themeTip ?? "", enabled: themeTipEnabled });
        setText(themeTip ?? "");
        setEnabled(themeTipEnabled);
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the theme tip." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next) => {
    const problem = validateThemeTip(next.text);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoThemeTip(next);
      const clean = { text: next.text.trim(), enabled: next.enabled };
      setSaved(clean);
      setText(clean.text);
      setMessage({ kind: "info", text: "Saved." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the theme tip." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const dirty = text.trim() !== saved.text || enabled !== saved.enabled;

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>🌗 Light and dark mode tip</strong>
      <p className="player-admin-help">
        Rondo mixes this tip in with the others. Tapping it switches between light and dark mode, so there is no page
        to pick. <code>{"{name}"}</code> becomes the member's first name. Leave it empty and save to use the built-in
        text.
      </p>
      <label className="player-admin-help">
        <input type="checkbox" checked={enabled} disabled={!loaded} onChange={(e) => setEnabled(e.target.checked)} /> Show
        this tip
      </label>
      <textarea
        rows={2}
        value={text}
        maxLength={RONDO_MESSAGE_MAX}
        placeholder={DEFAULT_THEME_TIP}
        disabled={!loaded}
        onChange={(e) => setText(e.target.value)}
        aria-label="Light and dark mode tip"
      />
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => save({ text, enabled })} disabled={busy || !loaded || !dirty}>
          {busy ? "Saving..." : "Save tip"}
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => save({ text: "", enabled: true })}
          disabled={busy || !loaded || (!saved.text && saved.enabled)}
        >
          Reset to built-in
        </button>
        <span className="player-admin-help">{text.length}/{RONDO_MESSAGE_MAX}</span>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};

/**
 * Staff tool: Rondo's first hello and the tips it pops up with. Each tip is what Rondo says and the page it opens;
 * the ➕ button adds one, and nothing needs a code change.
 */
export const RondoPanel = () => {
  const [tips, setTips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await fetchRondoSuggestions();
      if (rows === null) throw new Error("rondo_suggestions is not in the database yet. Run supabase/schema.sql and rls.sql.");
      setTips(rows);
    } catch (e) {
      setError(e?.message || "Could not load Rondo's tips.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (event) => {
    event.preventDefault();
    const problem = validateSuggestion(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await addRondoSuggestion({ message: draft.message.trim(), url: toCanonicalLink(draft.url) });
      setTips((prev) => [...prev, created]);
      setDraft(EMPTY_DRAFT);
      setAdding(false);
    } catch (e) {
      setError(e?.message || "Could not add the tip.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>🤖 Rondo</h3>
      <p className="player-admin-help">
        Rondo is the football buddy that pops up on the app with a suggestion. Each tip is what Rondo
        says and the page it opens (pick one from the list or type <code>?tab=weekly-tracker</code>).
        Use <code>{"{name}"}</code> to say the member's first name. Changes show on the next page load.
      </p>
      <TabLinkOptions />
      <GreetingEditor />
      <TipGapEditor />
      <ThemeTipEditor />
      <h4>Tips</h4>
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => setAdding((open) => !open)} aria-label="Add a tip" title="Add a tip">
          ➕ {adding ? "Close" : "Add a tip"}
        </button>
        <button className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
        {!loading && !error ? <span className="player-admin-help">{tips.length} tip{tips.length === 1 ? "" : "s"}</span> : null}
      </div>

      {adding ? (
        <form className="player-admin-add-row" onSubmit={handleAdd}>
          <input
            type="text"
            placeholder="What should Rondo say?"
            value={draft.message}
            maxLength={RONDO_MESSAGE_MAX}
            onChange={(e) => setDraft((d) => ({ ...d, message: e.target.value }))}
            aria-label="What Rondo says"
            autoFocus
          />
          <input
            type="text"
            list={TAB_LIST_ID}
            placeholder="Page to open, e.g. ?tab=weekly-tracker"
            value={draft.url}
            onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))}
            aria-label="Page it opens"
          />
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Adding..." : "Add"}
          </button>
        </form>
      ) : null}

      {error ? <div className="error-message">{error}</div> : null}
      {!loading && !error && tips.length === 0 ? (
        <p className="player-admin-help">No saved tips yet, so Rondo will only say hello and share the light and dark mode tip (if it is on). Add one with the ➕ button.</p>
      ) : null}

      {tips.length > 0 ? (
        <div className="player-admin-table-wrap">
          <table className="player-admin-table">
            <thead>
              <tr>
                <th>What Rondo says</th>
                <th>Page it opens</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tips.map((tip) => (
                <TipRow
                  key={tip.id}
                  tip={tip}
                  onSaved={(next) => setTips((prev) => prev.map((t) => (t.id === next.id ? next : t)))}
                  onDeleted={(id) => setTips((prev) => prev.filter((t) => t.id !== id))}
                  onError={setError}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
};
