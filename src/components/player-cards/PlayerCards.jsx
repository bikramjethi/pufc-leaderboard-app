import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured } from "../../lib/supabaseClient";
import { fetchMemberProfiles } from "../../services/supabase/data";
import {
  CARD_SORT_OPTIONS,
  buildCardList,
  filterAndSortCards,
} from "../../utils/player-cards.js";
import { usePlayerBadges } from "../../hooks/usePlayerBadges.js";
import { badgesFor } from "../../utils/player-badges.js";
import { PlayerProfileCard } from "./PlayerProfileCard.jsx";
import "./PlayerCards.css";

/** Every player's card in a grid, with the optional profile details members have filled in. */
export const PlayerCards = ({
  players,
  seasonLabel,
  memberName = null,
  seasonDataMap = null,
  extraNames = [],
  onEditProfile = null,
}) => {
  const [profileRows, setProfileRows] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [filledOnly, setFilledOnly] = useState(false);
  const [sortKey, setSortKey] = useState("name");

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    fetchMemberProfiles()
      .then((rows) => {
        if (!cancelled) setProfileRows(rows);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e?.message || "Could not load player profiles.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const badgesByPlayer = usePlayerBadges({ seasonDataMap, profileRows });
  const cards = useMemo(
    () => buildCardList({ players, profileRows, memberName, extraNames }),
    [players, profileRows, memberName, extraNames]
  );
  const visible = useMemo(
    () => filterAndSortCards(cards, { search, filledOnly, sortKey }),
    [cards, search, filledOnly, sortKey]
  );

  return (
    <div className="player-cards">
      <div className="player-cards__toolbar">
        <input
          type="search"
          className="player-cards__search"
          placeholder="Search name or nickname"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search players"
        />
        <select value={sortKey} onChange={(e) => setSortKey(e.target.value)} aria-label="Sort cards">
          {CARD_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <label className="player-cards__toggle">
          <input type="checkbox" checked={filledOnly} onChange={(e) => setFilledOnly(e.target.checked)} />
          Profiles filled in
        </label>
        <span className="player-cards__count">
          {visible.length} player{visible.length === 1 ? "" : "s"} · stats from {seasonLabel}
        </span>
      </div>

      {loadError ? <div className="error-message">{loadError}</div> : null}

      {visible.length === 0 ? (
        <p className="player-cards__empty">No players match.</p>
      ) : (
        <div className="player-cards__grid">
          {visible.map((card) => (
            <PlayerProfileCard
              key={card.name}
              name={card.name}
              profile={card.profile}
              photo={card.photo}
              stats={card.stats}
              isMe={card.isMe}
              badges={badgesFor(badgesByPlayer, card.name)}
            >
              {card.isMe && onEditProfile ? (
                <button type="button" className="profile-card__edit" onClick={onEditProfile}>
                  ✏️ Edit my profile
                </button>
              ) : null}
            </PlayerProfileCard>
          ))}
        </div>
      )}
    </div>
  );
};
