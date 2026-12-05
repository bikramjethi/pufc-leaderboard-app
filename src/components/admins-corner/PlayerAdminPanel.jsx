import { useEffect, useMemo, useState } from "react";
import {
  deletePlayerProfile,
  upsertPlayerProfile,
} from "../../services/supabase/data";
import { refreshPlayerProfiles } from "../../services/refreshPlayerProfiles";
import { usePlayerProfiles } from "../../hooks/usePlayerProfiles";
import {
  AVAILABILITY_OPTIONS,
  EMPTY_NEW_PLAYER,
  isRowDirty,
  toAdminRow,
  toProfile,
} from "./player-admin-utils";

export const PlayerAdminPanel = () => {
  const profiles = usePlayerProfiles();
  const [playersLoading, setPlayersLoading] = useState(false);
  const [playersError, setPlayersError] = useState("");
  const [newPlayer, setNewPlayer] = useState(EMPTY_NEW_PLAYER);
  // Unsaved edits: { [storedName]: { ...onlyTheFieldsTouched } }. Keeping just the
  // touched fields means an edit that matches the server again simply stops counting.
  const [edits, setEdits] = useState({});

  const items = useMemo(
    () =>
      (profiles || []).map(toAdminRow).map((server) => {
        const row = { ...server, ...edits[server.name] };
        return { originalName: server.name, row, dirty: isRowDirty(server, row) };
      }),
    [profiles, edits]
  );

  const editRow = (originalName, patch) =>
    setEdits((prev) => ({ ...prev, [originalName]: { ...prev[originalName], ...patch } }));

  const untrackedCount = items.filter((item) => !item.row.isTracked).length;

  // Marks every untracked row as tracked. Nothing is saved until the admin saves.
  const trackAll = () =>
    setEdits((prev) => {
      const next = { ...prev };
      items.forEach(({ originalName, row }) => {
        if (!row.isTracked) next[originalName] = { ...next[originalName], isTracked: true };
      });
      return next;
    });

  const discardEdit = (originalName) =>
    setEdits((prev) => {
      const next = { ...prev };
      delete next[originalName];
      return next;
    });

  const refreshPlayers = async () => {
    setPlayersLoading(true);
    setPlayersError("");
    try {
      await refreshPlayerProfiles();
    } catch (e) {
      setPlayersError(e?.message || "Failed to load players.");
    } finally {
      setPlayersLoading(false);
    }
  };

  // The panel only mounts while its tab is open, so mounting is the refresh trigger.
  useEffect(() => {
    refreshPlayers();
  }, []);

  const saveExistingPlayer = async (row, originalName) => {
    setPlayersError("");
    try {
      const nextName = String(row.name || "").trim();
      const prevName = String(originalName || "").trim();
      if (!nextName) {
        throw new Error("Player name is required.");
      }
      await upsertPlayerProfile(toProfile(row));
      if (prevName && prevName.toLowerCase() !== nextName.toLowerCase()) {
        await deletePlayerProfile(prevName);
      }
      discardEdit(prevName);
      await refreshPlayers();
    } catch (e) {
      setPlayersError(e?.message || "Failed to save player.");
    }
  };

  const deleteExistingPlayer = async (name) => {
    if (!window.confirm(`Delete ${name}?`)) return;
    setPlayersError("");
    try {
      await deletePlayerProfile(name);
      await refreshPlayers();
    } catch (e) {
      setPlayersError(e?.message || "Failed to delete player.");
    }
  };

  const addPlayer = async () => {
    if (!newPlayer.name.trim()) {
      setPlayersError("Player name is required.");
      return;
    }
    setPlayersError("");
    try {
      await upsertPlayerProfile(toProfile(newPlayer));
      setNewPlayer(EMPTY_NEW_PLAYER);
      await refreshPlayers();
    } catch (e) {
      setPlayersError(e?.message || "Failed to add player.");
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>Player Profiles</h3>
      <p className="player-admin-help">
        Manage names, positions, availability, tracked flag, and Fresh Legs exclusion.
        Changes are saved to Supabase.
      </p>
      {playersError ? <div className="error-message">{playersError}</div> : null}

      <div className="player-admin-toolbar">
        <button
          className="btn btn-secondary"
          onClick={trackAll}
          disabled={untrackedCount === 0}
        >
          Track all{untrackedCount > 0 ? ` (${untrackedCount})` : ""}
        </button>
        <span className="player-admin-help">
          Marks every player as tracked. Nothing is saved until you click Update on a row.
        </span>
      </div>

      <div className="player-admin-add-row">
        <input
          type="text"
          placeholder="Player name"
          value={newPlayer.name}
          onChange={(e) => setNewPlayer((prev) => ({ ...prev, name: e.target.value }))}
        />
        <select
          value={newPlayer.groupAvailibility}
          onChange={(e) =>
            setNewPlayer((prev) => ({ ...prev, groupAvailibility: e.target.value }))
          }
        >
          {AVAILABILITY_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Positions (comma-separated)"
          value={newPlayer.positionsText}
          onChange={(e) =>
            setNewPlayer((prev) => ({ ...prev, positionsText: e.target.value }))
          }
        />
        <label className="player-admin-tracked">
          <input
            type="checkbox"
            checked={newPlayer.isTracked}
            onChange={(e) => setNewPlayer((prev) => ({ ...prev, isTracked: e.target.checked }))}
          />
          Tracked
        </label>
        <label className="player-admin-tracked">
          <input
            type="checkbox"
            checked={newPlayer.excludeFromFreshLegs}
            onChange={(e) =>
              setNewPlayer((prev) => ({ ...prev, excludeFromFreshLegs: e.target.checked }))
            }
          />
          Exclude Fresh Legs
        </label>
        <button className="btn btn-primary" onClick={addPlayer}>
          Add
        </button>
      </div>

      <div className="player-admin-table-wrap">
        <table className="player-admin-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Availability</th>
              <th>Positions</th>
              <th>Tracked</th>
              <th>Exclude Fresh Legs</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <PlayerAdminRow
                key={item.originalName}
                item={item}
                onChange={editRow}
                onSave={saveExistingPlayer}
                onDelete={deleteExistingPlayer}
              />
            ))}
          </tbody>
        </table>
      </div>
      {playersLoading ? <p className="player-admin-help">Refreshing players...</p> : null}
    </div>
  );
};

const PlayerAdminRow = ({ item, onChange, onSave, onDelete }) => {
  const { originalName, row, dirty } = item;
  const change = (patch) => onChange(originalName, patch);

  return (
    <tr className={dirty ? "player-admin-row-dirty" : undefined}>
      <td>
        <input
          type="text"
          value={row.name}
          aria-label={`Name for ${originalName}`}
          onChange={(e) => change({ name: e.target.value })}
        />
      </td>
      <td>
        <select
          value={row.groupAvailibility}
          aria-label={`Availability for ${originalName}`}
          onChange={(e) => change({ groupAvailibility: e.target.value })}
        >
          {AVAILABILITY_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input
          type="text"
          value={row.positionsText}
          aria-label={`Positions for ${originalName}`}
          onChange={(e) => change({ positionsText: e.target.value })}
        />
      </td>
      <td>
        <input
          type="checkbox"
          checked={row.isTracked}
          aria-label={`Tracked: ${originalName}`}
          onChange={(e) => change({ isTracked: e.target.checked })}
        />
      </td>
      <td>
        <input
          type="checkbox"
          checked={row.excludeFromFreshLegs === true}
          aria-label={`Exclude from Fresh Legs: ${originalName}`}
          onChange={(e) => change({ excludeFromFreshLegs: e.target.checked })}
        />
      </td>
      <td className="player-admin-actions">
        <button className="btn btn-primary" onClick={() => onSave(row, originalName)}>
          Update
        </button>
        <button className="btn btn-secondary" onClick={() => onDelete(originalName)}>
          Delete
        </button>
      </td>
    </tr>
  );
};
