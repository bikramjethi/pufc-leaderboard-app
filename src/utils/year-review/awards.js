import { normalizeName } from "../member-match.js";

/**
 * Squad awards: each has a measure and a minimum, the player with the highest value wins it (ties
 * share it). A player can win several, most win none, and nobody is told they lost.
 */
const AWARDS = [
  { id: "golden-boot", emoji: "👟", title: "Golden Boot", text: (p) => `Top scorer of the year with ${p.goals} goals.`, value: (p) => p.goals, min: 1 },
  { id: "hat-trick-king", emoji: "🎩", title: "Hat-trick King", text: (p) => `${p.hatTricks} hat-trick${p.hatTricks === 1 ? "" : "s"}, more than anyone.`, value: (p) => p.hatTricks, min: 1 },
  { id: "iron-man", emoji: "🦾", title: "Iron Man", text: (p) => `Played the most games: ${p.games}.`, value: (p) => p.games, min: 1 },
  { id: "streak-keeper", emoji: "🔁", title: "Streak Keeper", text: (p) => `${p.streaks.attendance.length} matches in a row, the longest run in the squad.`, value: (p) => p.streaks.attendance.length, min: 4 },
  { id: "the-wall", emoji: "🧱", title: "The Wall", text: (p) => `${p.cleanSheets} clean sheets, the most in the squad.`, value: (p) => (p.isDefender ? p.cleanSheets : 0), min: 3 },
  { id: "winning-machine", emoji: "🏆", title: "Winning Machine", text: (p) => `Won ${Math.round(p.winRate * 100)}% of your games, the best among regulars.`, value: (p) => (p.ratedGames >= 10 ? p.winRate : 0), min: 0.01 },
  { id: "efficiency", emoji: "🎯", title: "Most Clinical", text: (p) => `${p.goalsPerGame.toFixed(2)} goals per game, the best rate among regulars.`, value: (p) => (p.games >= 8 ? p.goalsPerGame : 0), min: 0.2 },
  { id: "weekend-warrior", emoji: "🌅", title: "Weekend Warrior", text: (p) => `${p.weekendGames} weekend games, the most in the squad.`, value: (p) => p.weekendGames, min: 5 },
  { id: "midweek-hero", emoji: "🌙", title: "Midweek Hero", text: (p) => `${p.midweekGames} midweek games, the most in the squad.`, value: (p) => p.midweekGames, min: 5 },
  { id: "utility-player", emoji: "🔀", title: "Utility Player", text: (p) => `Played ${p.positions.length} different positions, the most in the squad.`, value: (p) => p.positions.length, min: 4 },
];

/** Map from normalized player name to that player's awards [{ id, emoji, title, text }]. */
export const computeAwards = (squad) => {
  const byPlayer = new Map();
  const all = [...squad.players.values()];
  AWARDS.forEach((award) => {
    const scored = all.map((player) => ({ player, value: award.value(player) })).filter((row) => row.value >= award.min);
    if (scored.length === 0) return;
    const best = Math.max(...scored.map((row) => row.value));
    scored
      .filter((row) => row.value === best)
      .forEach(({ player }) => {
        const key = normalizeName(player.name);
        if (!byPlayer.has(key)) byPlayer.set(key, []);
        byPlayer.get(key).push({ id: award.id, emoji: award.emoji, title: award.title, text: award.text(player) });
      });
  });
  return byPlayer;
};
