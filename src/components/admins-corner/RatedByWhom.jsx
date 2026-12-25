import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchAllRatingVotes } from "../../services/supabase/ratings";
import { FifaCard } from "../fifa/FifaCard.jsx";
import { Select } from "../ui/index.js";
import { VOTE_SORT_OPTIONS, groupVotesByPlayer, sortVotes } from "../../utils/rating-insights.js";

const MISSING_FUNCTION = "PGRST202";

/**
 * Rating Insights, "Rated by whom" (admin only). Every player who has been rated shows as a name chip
 * with how many people rated them. Click one to see each rating they received as a card, labelled with
 * who gave it, and sort the cards by overall, any one stat or the rater's name.
 */
export const RatedByWhom = () => {
  const [votes, setVotes] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [sortKey, setSortKey] = useState("ovr");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setVotes(await fetchAllRatingVotes());
      setError("");
    } catch (e) {
      setError(
        e?.code === MISSING_FUNCTION
          ? "This view needs the latest database functions. Run supabase/rls.sql."
          : e?.message || "Could not load the ratings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const players = useMemo(() => groupVotesByPlayer(votes), [votes]);
  const selected = players.find((player) => String(player.player_id) === String(selectedId)) ?? null;
  const cards = useMemo(() => (selected ? sortVotes(selected.votes, sortKey) : []), [selected, sortKey]);

  return (
    <div className="player-admin-panel">
      <p className="player-admin-help">
        Click a player to see every rating they received and who gave it. Only players someone has rated are listed.
        Only admins can see this; members are told so on the Rate Teammates page.
      </p>
      <div className="player-admin-toolbar">
        <button className="btn btn-secondary" onClick={load} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>
      <ul className="fifa-picker__list" aria-label="Rated players">
        {players.map((player) => {
          const isSelected = String(player.player_id) === String(selectedId);
          return (
            <li key={player.player_id}>
              <button
                type="button"
                className={`fifa-picker__chip is-rated${isSelected ? " is-selected" : ""}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedId(String(player.player_id))}
              >
                <span>{player.player_name}</span>
                <small>
                  rated by {player.count}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      {!loading && !error && players.length === 0 ? <p className="player-admin-help">Nobody has been rated yet.</p> : null}
      {error ? <div className="error-message">{error}</div> : null}

      {selected ? (
        <>
          <div className="fifa__toolbar">
            <h4>
              {selected.player_name} was rated by {selected.count} {selected.count === 1 ? "person" : "people"}
            </h4>
            <Select value={sortKey} onChange={(e) => setSortKey(e.target.value)} aria-label="Sort ratings">
              {VOTE_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <ul className="fifa__grid">
            {cards.map((card) => (
              <li className="fifa__cell" key={card.rater_player_id}>
                <span className="fifa__caption fifa__rated-by">Rated by {card.rater_name}</span>
                <FifaCard name={card.player_name} position={card.position} stats={card} ovr={card.ovr} photo={card.photo} />
                <span className="fifa__caption">{new Date(card.updated_at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
};
