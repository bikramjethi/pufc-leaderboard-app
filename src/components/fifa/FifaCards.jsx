import { Select } from "../ui/index.js";
import { useEffect, useMemo, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchCardWaitlist, fetchFifaCards } from "../../services/supabase/ratings";
import { CARD_SORT_OPTIONS, MIN_RATERS, pendingCards, sortCards, splitGoalkeepers, waitingCaption } from "../../utils/fifa-cards.js";
import { roleLabel } from "../../utils/player-roles.js";
import { FifaCard } from "./FifaCard.jsx";
import "./Fifa.css";

// Placeholder cards show "?" on every stat.
const UNKNOWN_STATS = { pac: "?", sho: "?", pas: "?", dri: "?", def: "?", phy: "?" };

/**
 * The FIFA Cards gallery: every player that at least 3 teammates have rated, with the averaged
 * ratings, then a "Waiting for ratings" section of "?" placeholders for rateable players who are
 * short of ratings. Open to everyone; a signed-in member's own card glows gold and leads the default view,
 * then sorts like any other card once a sort is chosen.
 * Props: userId (the login, or null), onRate (opens the Rate Teammates tab, or null).
 */
export const FifaCards = ({ userId = null, onRate = null }) => {
  const [cards, setCards] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("name");
  // Your own card leads the default view; once the sort is changed it takes its place in the order.
  const [sortChosen, setSortChosen] = useState(false);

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
    fetchCardWaitlist()
      .then((rows) => {
        if (!cancelled) setWaitlist(rows);
      })
      .catch(() => {}); // the cards still show without the placeholders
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

  // Goalkeepers have their own section: their stats (DIV, HAN, KIC...) are not comparable with the outfield ones.
  const { outfield, goalkeepers } = useMemo(() => {
    const parts = splitGoalkeepers(cards);
    const sort = (list) => sortCards(list, { sortKey, search, myPlayerId, pinMine: !sortChosen });
    return { outfield: sort(parts.outfield), goalkeepers: sort(parts.goalkeepers) };
  }, [cards, sortKey, sortChosen, search, myPlayerId]);
  // Players who can be rated but are short of ratings get a "?" card in a section of their own.
  const waiting = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return pendingCards(waitlist, cards).filter((row) => !needle || row.player_name.toLowerCase().includes(needle));
  }, [waitlist, cards, search]);
  const visibleCount = outfield.length + goalkeepers.length + waiting.length;
  const hasAnything = cards.length > 0 || waitlist.length > 0;

  const renderGrid = (list) => (
    <ul className="fifa__grid">
      {list.map((card) => (
        <li key={card.player_id} className={`fifa__cell${card.player_id === myPlayerId ? " fifa__cell--me" : ""}`}>
          <FifaCard name={card.player_name} position={card.position} playerType={card.player_type} stats={card} ovr={card.ovr} photo={card.photo} />
          <span className="fifa__caption">
            {card.player_id === myPlayerId ? "That's you · " : ""}{roleLabel(card.position, card.player_type)} · rated by {card.raters}
          </span>
        </li>
      ))}
    </ul>
  );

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
        <Select
          value={sortKey}
          onChange={(e) => {
            setSortKey(e.target.value);
            setSortChosen(true);
          }}
          aria-label="Sort cards"
        >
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
      {!loading && !error && !hasAnything ? (
        <p className="fifa__muted">No cards yet. A card shows up once {MIN_RATERS} teammates have rated a player.</p>
      ) : null}
      {!loading && hasAnything && visibleCount === 0 ? <p className="fifa__muted">No players match.</p> : null}

      {goalkeepers.length === 0 && waiting.length === 0 ? (
        renderGrid(outfield)
      ) : (
        <>
          {outfield.length > 0 ? (
            <section>
              <h3 className="fifa__section-title">Outfield players ({outfield.length})</h3>
              {renderGrid(outfield)}
            </section>
          ) : null}
          {goalkeepers.length > 0 ? (
            <section>
              <h3 className="fifa__section-title">Goalkeepers ({goalkeepers.length})</h3>
              {renderGrid(goalkeepers)}
            </section>
          ) : null}
          {waiting.length > 0 ? (
            <section>
              <h3 className="fifa__section-title">Waiting for ratings ({waiting.length})</h3>
              <p className="fifa__muted">
                These players can be rated but do not have a card yet. A card appears once {MIN_RATERS} teammates have rated them.
              </p>
              <ul className="fifa__grid">
                {waiting.map((row) => (
                  <li key={row.player_id} className={`fifa__cell fifa__cell--waiting${row.player_id === myPlayerId ? " fifa__cell--me" : ""}`}>
                    <FifaCard name={row.player_name} position={row.position} playerType={row.player_type} stats={UNKNOWN_STATS} ovr="?" photo={row.photo} />
                    <span className="fifa__caption">
                      {row.player_id === myPlayerId ? "That's you · " : ""}{waitingCaption(row.raters)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
};
