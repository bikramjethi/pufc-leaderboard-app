import { Select } from "../ui/index.js";
import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured } from "../../lib/supabaseClient";
import { fetchMemberProfiles } from "../../services/supabase/data";
import { fetchPlayerRoles } from "../../services/supabase/ratings";
import {
  CARD_SORT_OPTIONS,
  buildCardList,
  filterAndSortCards,
  partitionByLogin,
} from "../../utils/player-cards.js";
import { usePlayerBadges } from "../../hooks/usePlayerBadges.js";
import { usePlayerProfiles } from "../../hooks/usePlayerProfiles.js";
import { normalizeName } from "../../utils/member-match.js";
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

  // Official positions by normalised player name (public); a failure just leaves the free-text one.
  const [roleByName, setRoleByName] = useState(() => new Map());
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    fetchPlayerRoles()
      .then((rows) => {
        if (!cancelled) {
          setRoleByName(new Map(rows.map((row) => [normalizeName(row.player_name), { position: row.position, playerType: row.player_type }])));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const badgesByPlayer = usePlayerBadges({ seasonDataMap, profileRows });
  const playerProfiles = usePlayerProfiles();
  const loginNames = useMemo(
    () => new Set(playerProfiles.filter((p) => p.needsLogin).map((p) => normalizeName(p.name))),
    [playerProfiles]
  );
  // Players with a login always get a card, even with no stats in this season (so a new member
  // can see where theirs will be); the caller's extra names (Hall of Fame) are added too.
  const cardNames = useMemo(
    () => [...extraNames, ...playerProfiles.filter((p) => p.needsLogin).map((p) => p.name)],
    [extraNames, playerProfiles]
  );
  const cards = useMemo(
    () => buildCardList({ players, profileRows, memberName, extraNames: cardNames, loginNames }),
    [players, profileRows, memberName, cardNames, loginNames]
  );
  const visible = useMemo(
    () => filterAndSortCards(cards, { search, filledOnly, sortKey }),
    [cards, search, filledOnly, sortKey]
  );

  const grouped = useMemo(() => partitionByLogin(visible), [visible]);
  const sections = grouped
    ? [
        { id: "login", title: "Members with logins", cards: grouped.login },
        {
          id: "no-login",
          title: "Non login members",
          hint: "No login yet, so these players cannot fill in their profile.",
          cards: grouped.nonLogin,
        },
      ].filter((section) => section.cards.length > 0)
    : null;

  const renderGrid = (list) => (
    <div className="player-cards__grid">
      {list.map((card) => (
        <PlayerProfileCard
          key={card.name}
          name={card.name}
          profile={card.profile}
          photo={card.photo}
          stats={card.stats}
          isMe={card.isMe}
          badges={badgesFor(badgesByPlayer, card.name)}
          role={roleByName.get(normalizeName(card.name)) ?? null}
        >
          {card.isMe && onEditProfile ? (
            <button type="button" className="profile-card__edit" onClick={onEditProfile}>
              ✏️ Edit my profile
            </button>
          ) : null}
        </PlayerProfileCard>
      ))}
    </div>
  );

  return (
    <div className="player-cards">
      <div className="player-cards__toolbar" data-tour="player-cards-toolbar">
        <input
          type="search"
          className="player-cards__search"
          placeholder="Search name or nickname"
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
      ) : sections ? (
        sections.map((section) => (
          <section key={section.id} className="player-cards__section">
            <h3 className="player-cards__section-title">
              {section.title} <span>({section.cards.length})</span>
            </h3>
            {section.hint ? <p className="player-cards__section-hint">{section.hint}</p> : null}
            {renderGrid(section.cards)}
          </section>
        ))
      ) : (
        renderGrid(visible)
      )}
    </div>
  );
};
