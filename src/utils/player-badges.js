import { normalizeName } from "./member-match.js";
import { badgeOrder, describeBadge } from "./badges/badge-types.js";
import { buildAwardBadges } from "./badges/award-badges.js";
import { buildStatsBadges } from "./badges/stats-badges.js";

/**
 * Badges earned from real data (nobody fills these in). Each builder in ./badges returns a list of
 * { name, badge } entries; collectBadges groups them per player and sorts them. The registry of
 * badge types (labels, icons, order) is ./badges/badge-types.js.
 */

export { describeBadge };

/** Group entries by normalised player name; within a player: by type order, newest season first, best rank first. */
export const collectBadges = (entryLists) => {
  const byPlayer = new Map();
  entryLists.flat().forEach(({ name, badge }) => {
    const key = normalizeName(name);
    if (!key) return;
    if (!byPlayer.has(key)) byPlayer.set(key, []);
    byPlayer.get(key).push({ ...badge, id: `${badge.type}-${badge.season ?? "career"}-${badge.rank}` });
  });
  byPlayer.forEach((badges) =>
    badges.sort(
      (a, b) =>
        badgeOrder(a) - badgeOrder(b) ||
        Number(b.season ?? 0) - Number(a.season ?? 0) ||
        a.rank - b.rank
    )
  );
  return byPlayer;
};

/** The badges that need only the season stats and the awards files (no match sheets, no profiles). */
export const buildPlayerBadges = ({ seasonDataMap, awards, hallOfFame = [], liveSeason = null }) =>
  collectBadges([
    buildStatsBadges({ seasonDataMap, liveSeason }),
    buildAwardBadges({ awards, hallOfFame, seasonDataMap, liveSeason }),
  ]);

/** The badges for one player name (empty list when none). */
export const badgesFor = (badgesByPlayer, name) => badgesByPlayer?.get(normalizeName(name)) ?? [];
