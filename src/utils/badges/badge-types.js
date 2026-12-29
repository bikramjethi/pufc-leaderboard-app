import {
  ATTENDANCE_BADGE_TOP,
  BALLON_DOR_BADGE_TOP,
  DEFENDER_BADGE_MIN_MATCHES,
  EVER_PRESENT_TIERS,
  GOAL_MILESTONE_STEP,
  HAT_TRICK_TIERS,
  IRON_MAN_MIN_SEASON_GAMES,
  IRON_MAN_MIN_SHARE,
  MATCH_HERO_MIN_GOALS,
  PICK_BADGE_MIN_VOTES,
  RATE_BADGE_MIN_MATCHES,
  SCORER_BADGE_TOP,
  SCORER_MONTH_MIN_GOALS,
  SCORER_WEEK_MIN_GOALS,
  STREAK_BADGE_MIN_WEEKS,
  UTILITY_MIN_APPEARANCES,
} from "./badge-rules.js";
import { PICK_BADGES } from "./pick-badges.js";

/**
 * Every badge type in one place: how it reads on a chip, its icon, where it sorts, and the hover
 * text. A badge is { type, season, rank, value, provisional } (see rank.js makeBadge).
 *
 * `title` and `howToEarn` feed the Badge Library (built from badge-rules.js, so the text follows the real rules).
 * To add a badge type: add an entry here, then emit it from a builder in this folder.
 */

const live = (badge) => (badge.provisional ? ", season in progress" : "");
const plural = (n, word) => `${n} ${word}${Number(n) === 1 ? "" : "s"}`;
const tierList = (tiersBestFirst) => [...tiersBestFirst].reverse().join(", ");
const pct = (value) => `${Math.round(value * 1000) / 10}%`;
/** "(2026 ×3, 2025 ×2)" for badges that add up over seasons, or "". */
const split = (badge) => (badge.bySeason?.length ? ` (${badge.bySeason.map((row) => `${row.season} ×${row.count}`).join(", ")})` : "");

export const BADGE_TYPES = {
  hallOfFame: {
    order: 0,
    icon: "🏛️",
    title: "Hall of Fame",
    howToEarn: "Inducted into the PUFC Hall of Fame. The group decides this one: it is awarded, not earned by numbers.",
    label: () => "Hall of Fame",
    describe: (b) =>
      `Hall of Fame${b.season ? `, inducted ${b.season}` : ""}${b.value?.length ? ` (${b.value.join(", ")})` : ""}`,
  },
  ballonDor: {
    order: 1,
    icon: "⚽",
    title: "Ballon d'Or",
    howToEarn: `Finish in the top ${BALLON_DOR_BADGE_TOP} of the annual Ballon d'Or. The winner and the runner-up get a badge.`,
    label: (b) => (b.rank === 1 ? "Ballon d'Or" : "Ballon d'Or runner-up"),
    describe: (b) => (b.rank === 1 ? `Ballon d'Or winner ${b.season}` : `Ballon d'Or runner-up ${b.season}`),
  },
  topRater: {
    order: 1.5,
    icon: "🌟",
    title: "Top rater",
    howToEarn: "Rate more teammates than anyone else. If several members tie for the most, they share it.",
    label: () => "Top rater",
    showValue: (b) => `${b.value}`,
    describe: (b) => `Top rater: has rated the most teammates (${plural(b.value, "player")})`,
  },
  ratedCount: {
    order: 1.6,
    icon: "📝",
    title: "Players rated",
    howToEarn: "Rate a teammate on the Rate Teammates tab. Everyone who has rated at least one player gets this, and every extra player you rate adds one to the count.",
    label: (b) => `${plural(b.value, "player")} rated`,
    describe: (b) => `Has rated ${plural(b.value, "teammate")}.`,
  },
  topScorer: {
    order: 2,
    icon: "👟",
    title: "Top scorer",
    howToEarn: `Finish in the top ${SCORER_BADGE_TOP} scorers of a season. Ties share a place; first place is the Top scorer.`,
    label: (b) => (b.rank === 1 ? "Top scorer" : "Scorer"),
    showRank: (b) => b.rank > 1,
    describe: (b) => `${b.rank === 1 ? "Top scorer" : `#${b.rank} scorer`} ${b.season} (${plural(b.value, "goal")}${live(b)})`,
  },
  monthlyTopScorer: {
    order: 2.1,
    icon: "🥇",
    title: "Top scorer of the month",
    howToEarn: `Score the most goals in a calendar month (at least ${SCORER_MONTH_MIN_GOALS}). Ties share it, and a month counts once it has finished. The badge adds up every month you win.`,
    label: () => "Top scorer of the month",
    showValue: (b) => `×${b.value}`,
    describe: (b) => `Top scorer of the month ${plural(b.value, "time")}${split(b)}`,
  },
  weeklyTopScorer: {
    order: 2.2,
    icon: "🏅",
    title: "Top scorer of the week",
    howToEarn: `Score the most goals in a week, Monday to Sunday (at least ${SCORER_WEEK_MIN_GOALS}). Ties share it, and a week counts once it has finished. The badge adds up every week you win.`,
    label: () => "Top scorer of the week",
    showValue: (b) => `×${b.value}`,
    describe: (b) => `Top scorer of the week ${plural(b.value, "time")}${split(b)}`,
  },
  matchDayHero: {
    order: 2.3,
    icon: "🦸",
    title: "Match day hero",
    howToEarn: `Be the top scorer of a match, with at least ${MATCH_HERO_MIN_GOALS} goals (ties share it). The badge adds up every match you win.`,
    label: () => "Match day hero",
    showValue: (b) => `×${b.value}`,
    describe: (b) => `Match day hero ${plural(b.value, "time")}${split(b)}`,
  },
  defender: {
    order: 4,
    icon: "🛡️",
    title: "Top defender",
    howToEarn: `Concede the fewest goals per match as a defender in a season (at least ${DEFENDER_BADGE_MIN_MATCHES} defender appearances).`,
    label: () => "Top defender",
    describe: (b) => `Top defender ${b.season}: fewest goals conceded per match (${b.value}${live(b)})`,
  },
  cleanSheets: {
    order: 5,
    icon: "🧤",
    title: "Clean sheets",
    howToEarn: "Keep a clean sheet. Everyone with at least one gets this, and every extra clean sheet adds one to the count, across all seasons.",
    label: () => "Clean sheets",
    showValue: (b) => `×${b.value}`,
    describe: (b) => `${plural(b.value, "career clean sheet")}${split(b)}`,
  },
  efficiency: {
    order: 6,
    icon: "🎯",
    title: "Efficiency king",
    howToEarn: `Score the most goals per match in a season, after playing at least ${RATE_BADGE_MIN_MATCHES} matches.`,
    label: () => "Efficiency king",
    describe: (b) => `Best goals per match in ${b.season} (${b.value}${live(b)})`,
  },
  winner: {
    order: 7,
    icon: "🏆",
    title: "Winner",
    howToEarn: `Have the best win rate in a season, after playing at least ${RATE_BADGE_MIN_MATCHES} matches.`,
    label: () => "Winner",
    describe: (b) => `Best win rate in ${b.season} (${pct(b.value)}${live(b)})`,
  },
  attendance: {
    order: 8,
    icon: "📅",
    title: "Attendance",
    howToEarn: `Finish in the top ${ATTENDANCE_BADGE_TOP} for games played in a season.`,
    label: () => "Attendance",
    showRank: () => true,
    describe: (b) => `Attendance #${b.rank} in ${b.season} (${plural(b.value, "game")}${live(b)})`,
  },
  ironMan: {
    order: 9,
    icon: "💯",
    title: "Iron man",
    howToEarn: `Play at least ${pct(IRON_MAN_MIN_SHARE)} of a season's games (counted once the season has ${IRON_MAN_MIN_SEASON_GAMES} games on record).`,
    label: () => "Iron man",
    describe: (b) => `Played ${pct(b.value)} of the games in ${b.season}${live(b)}`,
  },
  midweek: {
    order: 10,
    icon: "⏰",
    title: "Mr. Midweek",
    howToEarn: "Play the most midweek games in a season.",
    label: () => "Mr. Midweek",
    describe: (b) => `Most midweek games in ${b.season} (${b.value}${live(b)})`,
  },
  weekend: {
    order: 11,
    icon: "🌅",
    title: "Mr. Weekend",
    howToEarn: "Play the most weekend games in a season.",
    label: () => "Mr. Weekend",
    describe: (b) => `Most weekend games in ${b.season} (${b.value}${live(b)})`,
  },
  streak: {
    order: 12,
    icon: "📆",
    title: "Never missed a week",
    howToEarn: `Play at least ${STREAK_BADGE_MIN_WEEKS} weeks in a row and have the longest run of the season.`,
    label: () => "Never missed a week",
    showValue: (b) => `${b.value}w`,
    describe: (b) => `Longest run of consecutive weeks played in ${b.season}: ${plural(b.value, "week")}${live(b)}`,
  },
  hatTricks: {
    order: 13,
    icon: "🎩",
    title: "Hat-tricks",
    howToEarn: `Score career hat-tricks: ${tierList(HAT_TRICK_TIERS)} earn the three tiers.`,
    label: () => "Hat-tricks",
    showValue: (b) => `×${b.value}`,
    describe: (b) => plural(b.value, "career hat-trick"),
  },
  goalMilestone: {
    order: 14,
    icon: "🔥",
    title: "Goal milestones",
    howToEarn: `Score career goals: a badge for every ${GOAL_MILESTONE_STEP} (${GOAL_MILESTONE_STEP}G, ${GOAL_MILESTONE_STEP * 2}G, ${GOAL_MILESTONE_STEP * 3}G and so on, no limit). You keep only the highest one you have reached.`,
    label: (b) => `${b.rank * GOAL_MILESTONE_STEP}G`,
    // Each milestone up to 500G has its own colours (see PlayerBadges.css); 500G and above all keep the 500G look.
    className: (b) => `player-badge--goal-${Math.min(b.rank, 10)}`,
    describe: (b) => `${b.rank * GOAL_MILESTONE_STEP}G club: ${plural(b.value, "career goal")}`,
  },
  everPresent: {
    order: 15,
    icon: "🎖️",
    title: "Ever-present",
    howToEarn: `Make career appearances: ${tierList(EVER_PRESENT_TIERS)} earn the three tiers.`,
    label: () => "Ever-present",
    showValue: (b) => `${b.value}`,
    describe: (b) => `${plural(b.value, "career appearance")}`,
  },
  utility: {
    order: 16,
    icon: "🎪",
    title: "Utility +",
    howToEarn: `Be listed in defence, midfield and attack (at least ${UTILITY_MIN_APPEARANCES} appearances with a listed position).`,
    label: () => "Utility +",
    describe: (b) => `Plays defence, midfield and attack (${plural(b.value, "appearance")} with a listed position)`,
  },
  allRounder: {
    order: 17,
    icon: "🔄",
    title: "Every position",
    howToEarn: "Play every position used on the match sheets within one season.",
    label: () => "Every position",
    describe: (b) => `Played all ${b.value} positions in ${b.season}${live(b)}`,
  },
  ownGoals: {
    order: 18,
    icon: "🤦",
    title: "Own-goal champion",
    howToEarn: "Score the most own goals in a season. A dubious honour nobody is chasing.",
    label: () => "Own-goal champion",
    describe: (b) => `Most own goals in ${b.season} (${b.value}${live(b)})`,
  },
  ...Object.fromEntries(
    PICK_BADGES.map(({ type, icon, title, ask }, i) => [
      type,
      {
        order: 19 + i * 0.1,
        icon,
        title,
        howToEarn: `Be named as ${ask} by more teammates than anyone else (at least ${PICK_BADGE_MIN_VOTES} picks).`,
        label: () => title,
        showValue: (b) => `×${b.value}`,
        describe: (b) => `Named as ${ask} by ${plural(b.value, "teammate")}`,
      },
    ])
  ),
  profileComplete: {
    order: 20,
    icon: "🎨",
    title: "Profile complete",
    howToEarn: "Reach 100% on My Profile: answer every question and add your own photo. Your card gets a gold frame too.",
    label: () => "Profile complete",
    describe: () => "100% profile: every question answered and a photo added",
  },
  joined: {
    order: 21,
    icon: "🌱",
    title: "Rookie / Joined / Veteran",
    howToEarn: "Comes with your first season: Rookie in the season you join, Veteran if you have played since the first season on record.",
    label: (b) => (b.value === "rookie" ? "Rookie" : b.value === "veteran" ? "Veteran" : "Joined"),
    describe: (b) =>
      b.value === "veteran"
        ? `Playing since ${b.season}, the first season on record`
        : b.value === "rookie"
          ? `First season: ${b.season}`
          : `Joined in ${b.season}`,
  },
};

export const badgeOrder = (badge) => BADGE_TYPES[badge.type]?.order ?? 99;

/** Hover text for a badge, e.g. "Attendance #2 in 2025 (74 games)". */
export const describeBadge = (badge) => BADGE_TYPES[badge.type]?.describe(badge) ?? badge.type;
