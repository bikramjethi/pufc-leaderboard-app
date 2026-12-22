import { Select } from "../ui/index.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { config } from "../../leaderboard-config.js";
import { fetchSeasonMatches } from "../../services/supabase/data";
import { fetchPlayerRoles, fetchRatablePlayers, setPlayerRole } from "../../services/supabase/ratings";
import { FIFA_POSITIONS, changesStatMeaning } from "../../utils/fifa-cards.js";
import { normalizeName } from "../../utils/member-match.js";
import { PLAYER_TYPE_MAX, PLAYER_TYPE_SUGGESTIONS, roleLabel, suggestPositions } from "../../utils/player-roles.js";

const staticMatchFiles = import.meta.glob("../../data/attendance-data/20*.json");

/** The match sheets for a season: the database when it is in use, else the bundled file. */
const loadMatches = async (season) => {
  if (config.SUPABASE?.enabled && Number(season) >= 2026) {
    try {
      return await fetchSeasonMatches(season);
    } catch {
      // fall back to the bundled sheets
    }
  }
  const load = staticMatchFiles[`../../data/attendance-data/${season}.json`];
  if (!load) return [];
  const module = await load();
  return (module.default ?? module).matches ?? [];
};

const savedDraft = (role) => ({ position: role?.position ?? "", type: role?.player_type ?? "" });
const sameDraft = (a, b) => a.position === b.position && a.type.trim() === b.type.trim();

/**
 * Each player's official role: a position plus a player type. Raters do not choose a position, they
 * rate the player in this role, and a player with no role yet cannot be rated. Edit the rows, then
 * save all changes at once. "Fill from match sheets" proposes a position for players the sheets
 * show at one position most of the time; nothing is saved until you press Save.
 */
export const PlayerRolesEditor = () => {
  const [players, setPlayers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  const load = useCallback(async () => {
    try {
      const [list, rows] = await Promise.all([fetchRatablePlayers(), fetchPlayerRoles()]);
      setPlayers(list);
      setRoles(rows);
      setDrafts({});
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not load the player positions." });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    loadMatches(config.STATS_LEADERBOARD?.defaultSeason ?? "2026")
      .then((matches) => {
        if (!cancelled) setSuggestions(suggestPositions(matches));
      })
      .catch(() => {}); // the suggestion button just stays empty
    return () => {
      cancelled = true;
    };
  }, []);

  const roleById = useMemo(() => new Map(roles.map((role) => [role.player_id, role])), [roles]);
  const suggestionByName = useMemo(() => new Map(suggestions.map((s) => [normalizeName(s.name), s])), [suggestions]);
  const draftOf = (id) => drafts[id] ?? savedDraft(roleById.get(id));
  const changed = players.filter((player) => !sameDraft(draftOf(player.id), savedDraft(roleById.get(player.id))));
  const missing = players.filter((player) => !roleById.has(player.id)).length;

  const edit = (id, patch) => setDrafts((prev) => ({ ...prev, [id]: { ...draftOf(id), ...patch } }));

  const fillFromSheets = () => {
    const next = { ...drafts };
    let filled = 0;
    players.forEach((player) => {
      const suggestion = suggestionByName.get(normalizeName(player.name));
      if (!roleById.has(player.id) && suggestion && !(next[player.id]?.position)) {
        next[player.id] = { ...savedDraft(null), ...(next[player.id] ?? {}), position: suggestion.position };
        filled += 1;
      }
    });
    setDrafts(next);
    setMessage({
      kind: "info",
      text: filled ? `Filled ${filled} positions from the match sheets. Add player types if you like, then press Save.` : "No unset player has a clear position on the match sheets.",
    });
  };

  const save = async () => {
    const crossing = changed.filter((player) => {
      const before = roleById.get(player.id);
      const after = draftOf(player.id);
      return before && changesStatMeaning(before.position, after.position || before.position);
    });
    const warning = crossing.length
      ? `\n\nThese players move between goalkeeper and outfield, so their existing ratings will be deleted: ${crossing.map((p) => p.name).join(", ")}.`
      : "";
    if (!window.confirm(`Save ${changed.length} change${changed.length === 1 ? "" : "s"}? Existing ratings of a changed player are relabelled with the new position.${warning}`)) return;

    setBusy(true);
    setMessage({ kind: "", text: "" });
    let saved = 0;
    let removedVotes = 0;
    const failed = [];
    for (const player of changed) {
      const draft = draftOf(player.id);
      try {
        removedVotes += Number(await setPlayerRole({ playerId: player.id, position: draft.position || null, playerType: draft.type.trim() })) || 0;
        saved += 1;
      } catch (e) {
        failed.push(`${player.name}: ${e?.message || "failed"}`);
      }
    }
    await load();
    setBusy(false);
    setMessage({
      kind: failed.length ? "error" : "info",
      text: `Saved ${saved} role${saved === 1 ? "" : "s"}${removedVotes ? `, deleted ${removedVotes} rating${removedVotes === 1 ? "" : "s"} that crossed the goalkeeper line` : ""}.${failed.length ? ` Not saved: ${failed.join("; ")}` : ""}`,
    });
  };

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>📌 Player positions</strong>
      <p className="player-admin-help">
        The position and type every rater uses for a player (for example ST · False 9). Raters cannot change it, and a
        player with no position cannot be rated yet. {missing} of {players.length} players have none.
      </p>
      {FIFA_POSITIONS.map(({ id }) => (
        <datalist id={`role-types-${id}`} key={id}>
          {(PLAYER_TYPE_SUGGESTIONS[id] ?? []).map((type) => (
            <option key={type} value={type} />
          ))}
        </datalist>
      ))}
      <div className="player-admin-toolbar">
        <button className="btn btn-secondary" onClick={fillFromSheets} disabled={busy || !suggestions.length}>
          Fill from match sheets ({suggestions.filter((s) => players.some((p) => normalizeName(p.name) === normalizeName(s.name) && !roleById.has(p.id))).length})
        </button>
        <button className="btn btn-primary" onClick={save} disabled={busy || changed.length === 0}>
          {busy ? "Saving..." : `Save ${changed.length} change${changed.length === 1 ? "" : "s"}`}
        </button>
      </div>
      <div className="player-admin-table-wrap">
        <table className="player-admin-table">
          <thead>
            <tr>
              <th>Player</th>
              <th>Position</th>
              <th>Player type</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {players.map((player) => {
              const draft = draftOf(player.id);
              const suggestion = suggestionByName.get(normalizeName(player.name));
              const saved = roleById.get(player.id);
              return (
                <tr key={player.id} className={sameDraft(draft, savedDraft(saved)) ? undefined : "player-admin-row-dirty"}>
                  <td>{player.name}</td>
                  <td>
                    <Select size="sm" value={draft.position} onChange={(e) => edit(player.id, { position: e.target.value })} disabled={busy} aria-label={`Position for ${player.name}`}>
                      <option value="">Not set</option>
                      {FIFA_POSITIONS.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {id} · {label}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={draft.type}
                      maxLength={PLAYER_TYPE_MAX}
                      list={draft.position ? `role-types-${draft.position}` : undefined}
                      placeholder={draft.position ? "e.g. " + (PLAYER_TYPE_SUGGESTIONS[draft.position]?.[0] ?? "") : "Pick a position first"}
                      disabled={busy || !draft.position}
                      onChange={(e) => edit(player.id, { type: e.target.value })}
                      aria-label={`Player type for ${player.name}`}
                    />
                  </td>
                  <td className="player-admin-help">
                    {saved ? `Now: ${roleLabel(saved.position, saved.player_type)}` : suggestion ? `Sheets: ${suggestion.position} (${Math.round(suggestion.share * 100)}% of ${suggestion.appearances})` : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};
