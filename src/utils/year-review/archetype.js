/**
 * The player's title for the year. Every rule gives a strength from 0 to 1 (0 = does not apply);
 * the strongest wins and ties go to the earlier rule. Everyone gets one: when no rule applies it is
 * "The Team Player".
 */
const share = (part, whole) => (whole > 0 ? part / whole : 0);

const RULES = [
  {
    id: "sniper", emoji: "🎯", title: "The Sniper",
    blurb: "When the ball reached you near goal, the net usually did too.",
    strength: (p) => (p.games >= 5 && p.goalsPerGame >= 0.7 ? Math.min(1, p.goalsPerGame / 1.5) : 0),
  },
  {
    id: "hat-trick-hunter", emoji: "🎩", title: "The Hat-trick Hunter",
    blurb: "Why score one when you can score three?",
    strength: (p) => (p.hatTricks >= 2 ? Math.min(1, 0.5 + p.hatTricks / 6) : 0),
  },
  {
    id: "wall", emoji: "🧱", title: "The Wall",
    blurb: "Shots came in. Not many went past you.",
    strength: (p) => (p.isDefender && p.cleanSheets >= 3 ? Math.min(1, p.cleanSheets / 10 + 0.3) : 0),
  },
  {
    id: "mr-reliable", emoji: "🔁", title: "Mr Reliable",
    blurb: "If there was a game, you were there.",
    strength: (p) => (p.attendanceRate >= 0.7 ? p.attendanceRate : 0),
  },
  {
    id: "winner", emoji: "🏆", title: "The Winner",
    blurb: "Whichever side you were on tended to come out on top.",
    strength: (p) => (p.ratedGames >= 10 && p.winRate >= 0.6 ? p.winRate : 0),
  },
  {
    id: "utility", emoji: "🔀", title: "The Utility Knife",
    blurb: "Put you anywhere, and you made it work.",
    strength: (p) => (p.positions.length >= 4 ? Math.min(1, p.positions.length / 6) : 0),
  },
  {
    id: "weekend-warrior", emoji: "🌅", title: "The Weekend Warrior",
    blurb: "Weekends were made for this.",
    strength: (p) => (p.games >= 8 && share(p.weekendGames, p.games) >= 0.75 ? share(p.weekendGames, p.games) : 0),
  },
  {
    id: "midweek-regular", emoji: "🌙", title: "The Midweek Regular",
    blurb: "While others rested, you turned up on a weeknight.",
    strength: (p) => (p.games >= 8 && share(p.midweekGames, p.games) >= 0.75 ? share(p.midweekGames, p.games) : 0),
  },
  {
    id: "comeback-kid", emoji: "↩️", title: "The Comeback Kid",
    blurb: "Away for a while, and back in style.",
    strength: (p) => (p.biggestBreak ? Math.min(1, 0.5 + p.biggestBreak.missed / 20) : 0),
  },
  {
    id: "newcomer", emoji: "🌱", title: "The Rising Name",
    blurb: "A season of firsts. There is more to come.",
    strength: (p) => (p.games <= 5 ? 0.4 : 0),
  },
];

const TEAM_PLAYER = {
  id: "team-player", emoji: "🤝", title: "The Team Player",
  blurb: "Every squad needs people who simply show up and play. That is you.",
};

export const pickArchetype = (player) => {
  let best = null;
  RULES.forEach((rule) => {
    const strength = rule.strength(player);
    if (strength > (best?.strength ?? 0)) best = { rule, strength };
  });
  const { id, emoji, title, blurb } = best ? best.rule : TEAM_PLAYER;
  return { id, emoji, title, blurb };
};
