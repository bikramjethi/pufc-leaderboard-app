import { entry, makeBadge } from "./rank.js";

/**
 * Badges for rating teammates. `counts` are { player_name, rated } rows (see get_rater_counts):
 * everyone who has rated at least one player gets a "N players rated" badge, and whoever rated the
 * most gets "Top rater". There is no second or third place; a tie at the top shares the badge.
 */

/** Players rated before "Top rater" is awarded (so one rating does not earn a trophy). */
export const TOP_RATER_MIN = 3;

export const buildRaterBadges = ({ counts }) => {
  const rows = (counts ?? [])
    .map((row) => ({ name: row?.player_name, rated: Number(row?.rated) }))
    .filter((row) => row.name && Number.isFinite(row.rated) && row.rated > 0);

  const out = rows.map((row) => entry(row.name, makeBadge("ratedCount", { value: row.rated })));
  const top = Math.max(0, ...rows.map((row) => row.rated));
  if (top >= TOP_RATER_MIN) {
    rows.filter((row) => row.rated === top).forEach((row) => out.push(entry(row.name, makeBadge("topRater", { value: top }))));
  }
  return out;
};
