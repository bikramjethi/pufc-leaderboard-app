import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchRaterVotes, fetchRatingRaters } from "../../services/supabase/ratings";
import { FifaCard } from "../fifa/FifaCard.jsx";
import { overallRating } from "../../utils/fifa-cards.js";

/**
 * Rating Insights, "Who rated whom" (admin only). Every member with a login shows as a name chip with
 * how many players they have rated (the list is read fresh each time this tab opens or is refreshed,
 * so new logins appear). Click a chip to see the card of every player they have rated, built from
 * their own numbers.
 */
export const WhoRatedWhom = () => {
  const [raters, setRaters] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [votes, setVotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingVotes, setLoadingVotes] = useState(false);
  const [error, setError] = useState("");

  const loadRaters = useCallback(async () => {
    setLoading(true);
    try {
      setRaters(await fetchRatingRaters());
      setError("");
    } catch (e) {
      setError(e?.message || "Could not load the members.");
    } finally {
      setLoading(false);
    }
  }, []);

  const latestRequest = useRef(0);
  const loadVotes = useCallback(async (id) => {
    const request = ++latestRequest.current; // a slower answer for a member clicked earlier is ignored
    if (!id) {
      setVotes([]);
      return;
    }
    setLoadingVotes(true);
    try {
      const rows = await fetchRaterVotes(Number(id));
      if (request !== latestRequest.current) return;
      setVotes(rows);
      setError("");
    } catch (e) {
      if (request !== latestRequest.current) return;
      setVotes([]);
      setError(e?.message || "Could not load their ratings.");
    } finally {
      if (request === latestRequest.current) setLoadingVotes(false);
    }
  }, []);

  const choose = (id) => {
    setSelectedId(id);
    setVotes([]); // never show the previous member's cards under the new name
    loadVotes(id);
  };

  useEffect(() => {
    loadRaters();
  }, [loadRaters]);

  const refresh = async () => {
    await loadRaters();
    await loadVotes(selectedId);
  };

  const cards = useMemo(
    () =>
      votes
        .map((vote) => ({ ...vote, ovr: overallRating(vote.position, vote) }))
        .sort((a, b) => b.ovr - a.ovr || a.player_name.localeCompare(b.player_name)),
    [votes]
  );
  const sortedRaters = useMemo(() => [...raters].sort((a, b) => a.player_name.localeCompare(b.player_name)), [raters]);
  const selected = raters.find((rater) => String(rater.player_id) === String(selectedId));
  const totalRatings = raters.reduce((sum, rater) => sum + rater.ratings_given, 0);
  const raterCount = raters.filter((rater) => rater.ratings_given > 0).length;

  return (
    <div className="player-admin-panel">
      <p className="player-admin-help">
        Click a member to see every player they have rated and the numbers they gave. Only admins can see this;
        members are told so on the Rate Teammates page.
      </p>
      <div className="player-admin-toolbar">
        <button className="btn btn-secondary" onClick={refresh} disabled={loading || loadingVotes}>
          {loading ? "Loading members..." : "Refresh"}
        </button>
      </div>
      <ul className="fifa-picker__list" aria-label="Members">
        {sortedRaters.map((rater) => {
          const isSelected = String(rater.player_id) === String(selectedId);
          return (
            <li key={rater.player_id}>
              <button
                type="button"
                className={`fifa-picker__chip${isSelected ? " is-selected" : ""}${rater.ratings_given > 0 ? " is-rated" : ""}`}
                aria-pressed={isSelected}
                onClick={() => choose(String(rater.player_id))}
              >
                <span>{rater.player_name}</span>
                <small>
                  {rater.ratings_given} rated{rater.is_active ? "" : " · inactive"}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      {!loading && raters.length > 0 ? (
        <p className="player-admin-help">
          {raters.length} member{raters.length === 1 ? "" : "s"} with a login · {raterCount} have rated someone ·{" "}
          {totalRatings} rating{totalRatings === 1 ? "" : "s"} in total
        </p>
      ) : null}
      {error ? <div className="error-message">{error}</div> : null}

      {selected ? (
        <>
          <h4>
            {selected.player_name} has rated {cards.length} player{cards.length === 1 ? "" : "s"}
          </h4>
          {loadingVotes ? <p className="player-admin-help">Loading...</p> : null}
          {!loadingVotes && cards.length === 0 ? <p className="player-admin-help">No ratings yet.</p> : null}
          <ul className="fifa__grid">
            {cards.map((card) => (
              <li className="fifa__cell" key={card.player_id}>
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
