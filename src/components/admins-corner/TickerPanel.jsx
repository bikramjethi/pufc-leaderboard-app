import { useCallback, useEffect, useState } from "react";
import { addTickerMessage, deleteTickerMessage, fetchTickerMessages } from "../../services/supabase/data";
import { cleanTickerMessage } from "../../utils/ticker.js";

/**
 * Admin tool: the messages scrolling in the "EXTRA TIME" ticker on the leaderboard. Add one with
 * the form, remove one with 🗑️; the leaderboard picks the change up on its next load. The list in
 * src/ticker-messages.js is only a fallback for when the database cannot be read.
 */
export const TickerPanel = () => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await fetchTickerMessages();
      if (rows === null) throw new Error("ticker_messages is not in the database yet. Run supabase/schema.sql and rls.sql.");
      setMessages(rows);
    } catch (e) {
      setError(e?.message || "Could not load the ticker messages.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (event) => {
    event.preventDefault();
    const message = cleanTickerMessage(draft);
    if (!message) {
      setError("Type a message to add.");
      return;
    }
    setAdding(true);
    setError("");
    try {
      const created = await addTickerMessage(message);
      setMessages((prev) => [...prev, created]);
      setDraft("");
    } catch (e) {
      setError(e?.message || "Could not add the message.");
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Remove this message from the ticker?\n\n${row.message}`)) return;
    setBusyId(row.id);
    setError("");
    try {
      await deleteTickerMessage(row.id);
      setMessages((prev) => prev.filter((m) => m.id !== row.id));
    } catch (e) {
      setError(e?.message || "Could not remove the message.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>📰 Ticker</h3>
      <p className="player-admin-help">
        The scrolling "EXTRA TIME" messages on the leaderboard, shown in random order. Changes show the
        next time the leaderboard loads. Remove every message and the ticker disappears.
      </p>

      <form className="player-admin-add-row" onSubmit={handleAdd}>
        <input
          type="text"
          placeholder="New ticker message, emoji welcome 🎉"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="New ticker message"
        />
        <button type="submit" className="btn btn-primary" disabled={adding || loading || !draft.trim()}>
          {adding ? "Adding..." : "➕ Add"}
        </button>
        <button type="button" className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
      </form>

      {error ? <div className="error-message">{error}</div> : null}
      {!loading && !error ? (
        <p className="player-admin-help">
          {messages.length === 0 ? "No messages, so the ticker is hidden." : `${messages.length} message${messages.length === 1 ? "" : "s"}`}
        </p>
      ) : null}

      {messages.length > 0 ? (
        <div className="player-admin-table-wrap">
          <table className="player-admin-table">
            <thead>
              <tr>
                <th>Message</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {messages.map((row) => (
                <tr key={row.id}>
                  <td>{row.message}</td>
                  <td>
                    <button
                      className="btn btn-secondary"
                      onClick={() => handleDelete(row)}
                      disabled={busyId === row.id}
                      aria-label={`Remove: ${row.message}`}
                    >
                      🗑️
                    </button>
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
