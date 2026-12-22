import { Select } from "../ui/index.js";
import { useCallback, useEffect, useState } from "react";
import { fetchRatablePlayers, staffClearVotes } from "../../services/supabase/ratings";
import { PlayerRolesEditor } from "./PlayerRolesEditor.jsx";

const PlayerSelect = ({ players, value, onChange, placeholder, label }) => (
  <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
    <option value="">{placeholder}</option>
    {players.map((player) => (
      <option key={player.id} value={player.id}>
        {player.name}
      </option>
    ))}
  </Select>
);

/**
 * Moderation for the FIFA cards. Votes themselves stay private, even from staff: staff set each
 * player's official position and type, and can clear every vote from one rater.
 */
export const RatingsAdminPanel = () => {
  const [players, setPlayers] = useState([]);
  const [rater, setRater] = useState("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  const load = useCallback(async () => {
    try {
      setPlayers(await fetchRatablePlayers());
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not load the ratings tools." });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const nameOf = (id) => players.find((player) => player.id === id)?.name ?? `#${id}`;

  const run = async (action, done) => {
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      const result = await action();
      await load();
      setMessage({ kind: "info", text: done(result) });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "That did not work." });
    } finally {
      setBusy(false);
    }
  };

  const clearVotes = () => {
    const target = about ? ` about ${nameOf(Number(about))}` : "";
    if (!window.confirm(`Delete ${nameOf(Number(rater))}'s ratings${target}? This cannot be undone.`)) return;
    run(
      () => staffClearVotes(Number(rater), about ? Number(about) : null),
      (removed) => `Removed ${removed} rating${removed === 1 ? "" : "s"}.`
    );
  };

  return (
    <div className="player-admin-panel">
      <h3>FIFA card ratings</h3>
      <p className="player-admin-help">
        Members cannot see each other's ratings. These tools set each player's position or remove a rater who is clearly gaming it.
        To see who rated whom, use Rating Insights (admins only).
      </p>

      <PlayerRolesEditor />

      <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <strong>🧹 Clear a rater's votes</strong>
        <PlayerSelect players={players} value={rater} onChange={setRater} placeholder="Rater..." label="Rater" />
        <PlayerSelect players={players} value={about} onChange={setAbout} placeholder="About anyone (leave empty for all)" label="About player" />
        <div className="player-admin-toolbar">
          <button className="btn btn-secondary" onClick={clearVotes} disabled={busy || !rater}>
            Delete votes
          </button>
        </div>
      </div>

      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};
