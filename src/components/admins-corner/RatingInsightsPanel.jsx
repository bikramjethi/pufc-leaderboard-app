import { Select } from "../ui/index.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchRaterVotes, fetchRatingRaters } from "../../services/supabase/ratings";
import { FifaCard } from "../fifa/FifaCard.jsx";
import { overallRating } from "../../utils/fifa-cards.js";

/**
 * Admin only. Pick a member (everyone with a login; the list is read fresh each time this tab opens
 * or is refreshed, so new logins appear) and see the card of every player they have rated, built
 * from their own numbers.
 */
export const RatingInsightsPanel = () => {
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

  const loadVotes = useCallback(async (id) => {
    if (!id) {
      setVotes([]);
      return;
    }
    setLoadingVotes(true);
    try {
      setVotes(await fetchRaterVotes(Number(id)));
      setError("");
    } catch (e) {
      setVotes([]);
      setError(e?.message || "Could not load their ratings.");
    } finally {
      setLoadingVotes(false);
    }
  }, []);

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
  const selected = raters.find((rater) => String(rater.player_id) === String(selectedId));
  const totalRatings = raters.reduce((sum, rater) => sum + rater.ratings_given, 0);
  const raterCount = raters.filter((rater) => rater.ratings_given > 0).length;

  return (
    <div className="player-admin-panel">
      <h3>Rating Insights</h3>
      <p className="player-admin-help">
        Pick a member to see every player they have rated and the numbers they gave. Only admins can see this;
        members are told so on the Rate Teammates page.
      </p>
      <div className="player-admin-add-row">
        <Select
          value={selectedId}
          disabled={loading}
          onChange={(e) => {
            setSelectedId(e.target.value);
            loadVotes(e.target.value);
          }}
          aria-label="Member"
        >
          <option value="">{loading ? "Loading members..." : "Choose a member..."}</option>
          {raters.map((rater) => (
            <option key={rater.player_id} value={rater.player_id}>
              {rater.player_name} ({rater.ratings_given} rated){rater.is_active ? "" : " · inactive"}
            </option>
          ))}
        </Select>
        <button className="btn btn-secondary" onClick={refresh} disabled={loading || loadingVotes}>
          Refresh
        </button>
      </div>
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
