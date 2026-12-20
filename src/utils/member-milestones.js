import { isMemberPlayer } from "./member-match.js";

const MILESTONES = {
  goals: { icon: "⚽", noun: "goals", steps: [10, 25, 50, 75, 100, 150, 200, 300] },
  matches: { icon: "👟", noun: "games", steps: [10, 25, 50, 75, 100, 150, 200, 300] },
  hatTricks: { icon: "🎩", noun: "hat tricks", steps: [1, 3, 5, 10, 15, 20] },
  cleanSheets: { icon: "🧤", noun: "clean sheets", steps: [5, 10, 25, 50, 75, 100] },
};

const KEYS = Object.keys(MILESTONES);

/** The member's totals across every season they appear in. */
export const sumCareerTotals = (allSeasonData, memberName) => {
  const totals = Object.fromEntries(KEYS.map((key) => [key, 0]));
  Object.values(allSeasonData ?? {}).forEach((players) => {
    const row = (players ?? []).find((p) => isMemberPlayer(p, memberName));
    if (!row) return;
    KEYS.forEach((key) => {
      totals[key] += Number(row[key]) || 0;
    });
  });
  return totals;
};

/**
 * - unlocked: the highest milestone reached in each category ("50 goals")
 * - next: the closest milestone still ahead in each category, nearest first ("2 goals from 50")
 */
export const getMilestones = (totals) => {
  const unlocked = [];
  const next = [];
  KEYS.forEach((key) => {
    const { icon, noun, steps } = MILESTONES[key];
    const value = totals[key] ?? 0;
    const reached = steps.filter((step) => value >= step);
    const ahead = steps.find((step) => value < step);
    if (reached.length) unlocked.push({ key, icon, noun, step: reached[reached.length - 1] });
    if (ahead !== undefined) next.push({ key, icon, noun, step: ahead, remaining: ahead - value });
  });
  next.sort((a, b) => a.remaining - b.remaining);
  return { unlocked, next };
};
