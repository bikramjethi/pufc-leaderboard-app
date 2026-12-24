import { Select } from "../ui/index.js";
import { useEffect, useMemo, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchFifaCards } from "../../services/supabase/ratings";
import { CARD_SORT_OPTIONS, MIN_RATERS, sortCards } from "../../utils/fifa-cards.js";
import { roleLabel } from "../../utils/player-roles.js";
import { FifaCard } from "./FifaCard.jsx";
import "./Fifa.css";

/**
 * The FIFA Cards gallery: every player that at least 3 teammates have rated, with the averaged
 * ratings. Open to everyone; a signed-in member's own card comes first and glows.
 * Props: userId (the login, or null), onRate (opens the Rate Teammates tab, or null).
 */
export const FifaCards = ({ userId = null, onRate = null }) => {
  const [cards, setCards] = useState([]);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("name");

  useEffect(() => {
    let cancelled = false;
    fetchFifaCards()
      .then((rows) => {
        if (!cancelled) setCards(rows);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || "Could not load the cards.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setMyPlayerId(null);
    if (!userId) return undefined;
    getMyPlayer(userId)
      .then((me) => {
        if (!cancelled) setMyPlayerId(me?.playerId ?? null);
      })
      .catch(() => {}); // the gallery still works without knowing who you are
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const visible = useMemo(() => sortCards(cards, { sortKey, search, myPlayerId }), [cards, sortKey, search, myPlayerId]);

  return (
    <div className="fifa">
      <div className="fifa__toolbar" data-tour="fifa-toolbar">
        <input
          type="search"
          placeholder="Search a player"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search players"
        />
        <Select value={sortKey} onChange={(e) => setSortKey(e.target.value)} aria-label="Sort cards">
          {CARD_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <span className="fifa__muted">
          {cards.length} card{cards.length === 1 ? "" : "s"}
        </span>
        {onRate ? (
          <button type="button" className="fifa-btn fifa-btn--primary" onClick={onRate}>
            Rate teammates
          </button>
        ) : null}
      </div>
      <p className="fifa__muted">
        Ratings come from teammates: each card is the average of everyone who rated that player, and it appears once{" "}
        {MIN_RATERS} teammates have rated them.
      </p>

      {error ? <div className="error-message">{error}</div> : null}
      {loading ? <p className="fifa__muted">Loading...</p> : null}
      {!loading && !error && cards.length === 0 ? (
        <p className="fifa__muted">No cards yet. A card shows up once {MIN_RATERS} teammates have rated a player.</p>
      ) : null}
      {!loading && cards.length > 0 && visible.length === 0 ? <p className="fifa__muted">No players match.</p> : null}

      <ul className="fifa__grid">
        {visible.map((card) => (
          <li key={card.player_id} className={`fifa__cell${card.player_id === myPlayerId ? " fifa__cell--me" : ""}`}>
            <FifaCard name={card.player_name} position={card.position} playerType={card.player_type} stats={card} ovr={card.ovr} photo={card.photo} />
            <span className="fifa__caption">
              {card.player_id === myPlayerId ? "That's you · " : ""}{roleLabel(card.position, card.player_type)} · rated by {card.raters}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
