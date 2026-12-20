import { entry, makeBadge, rankRows } from "./rank.js";

/**
 * Badges from the attendance leaderboard files ({ summary: { totalGames }, players: [{ name,
 * totalGames, midweekGames, weekendGames }] }), which exist for 2025 onwards.
 */

/** Share of the season's games needed for Iron man. */
export const IRON_MAN_MIN_SHARE = 0.9;
/** Share-based badges wait until the season has at least this many games on record. */
export const IRON_MAN_MIN_SEASON_GAMES = 10;

/** One row per player: the largest figure wins if a name is listed twice. */
const uniquePlayers = (players) => {
  const byName = new Map();
  (players ?? []).forEach((p) => {
    if (!p?.name || p.name === "Others") return;
    const known = byName.get(p.name);
    if (!known || (Number(p.totalGames) || 0) > (Number(known.totalGames) || 0)) byName.set(p.name, p);
  });
  return [...byName.values()];
};

export const buildAttendanceBadges = ({ attendanceBySeason, liveSeason = null }) => {
  const out = [];
  Object.entries(attendanceBySeason ?? {}).forEach(([season, file]) => {
    const players = uniquePlayers(file?.players);
    const seasonGames = Number(file?.summary?.totalGames) || 0;

    if (seasonGames >= IRON_MAN_MIN_SEASON_GAMES) {
      players.forEach((p) => {
        const share = (Number(p.totalGames) || 0) / seasonGames;
        if (share >= IRON_MAN_MIN_SHARE) out.push(entry(p.name, makeBadge("ironMan", { season, value: Math.min(share, 1), liveSeason })));
      });
    }

    [
      ["midweek", "midweekGames"],
      ["weekend", "weekendGames"],
    ].forEach(([type, field]) => {
      rankRows(players, (p) => p[field], { minValue: 1 })
        .filter((row) => row.rank === 1)
        .forEach((row) => out.push(entry(row.name, makeBadge(type, { season, value: row.value, liveSeason }))));
    });
  });
  return out;
};
