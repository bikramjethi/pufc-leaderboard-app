/**
 * Every badge type in one place: how it reads on a chip, its icon, where it sorts, and the hover
 * text. A badge is { type, season, rank, value, provisional } (see rank.js makeBadge).
 *
 * To add a badge type: add an entry here, then emit it from a builder in this folder.
 */

const live = (badge) => (badge.provisional ? ", season in progress" : "");
const plural = (n, word) => `${n} ${word}${Number(n) === 1 ? "" : "s"}`;
const pct = (value) => `${Math.round(value * 1000) / 10}%`;

export const BADGE_TYPES = {
  hallOfFame: {
    order: 0,
    icon: "🏛️",
    label: () => "Hall of Fame",
    describe: (b) =>
      `Hall of Fame${b.season ? `, inducted ${b.season}` : ""}${b.value?.length ? ` (${b.value.join(", ")})` : ""}`,
  },
  ballonDor: {
    order: 1,
    icon: "⚽",
    label: (b) => (b.rank === 1 ? "Ballon d'Or" : "Ballon d'Or runner-up"),
    describe: (b) => (b.rank === 1 ? `Ballon d'Or winner ${b.season}` : `Ballon d'Or runner-up ${b.season}`),
  },
  topRater: {
    order: 1.5,
    icon: "🌟",
    label: () => "Top rater",
    showValue: (b) => `${b.value}`,
    describe: (b) => `Top rater: has rated the most teammates (${plural(b.value, "player")})`,
  },
  ratedCount: {
    order: 1.6,
    icon: "📝",
    label: (b) => `${plural(b.value, "player")} rated`,
    describe: (b) => `Has rated ${plural(b.value, "teammate")}.`,
  },
  topScorer: {
    order: 2,
    icon: "👟",
    label: (b) => (b.rank === 1 ? "Top scorer" : "Scorer"),
    showRank: (b) => b.rank > 1,
    describe: (b) => `${b.rank === 1 ? "Top scorer" : `#${b.rank} scorer`} ${b.season} (${plural(b.value, "goal")}${live(b)})`,
  },
  defender: {
    order: 4,
    icon: "🛡️",
    label: () => "Top defender",
    describe: (b) => `Top defender ${b.season}: fewest goals conceded per match (${b.value}${live(b)})`,
  },
  efficiency: {
    order: 6,
    icon: "🎯",
    label: () => "Efficiency king",
    describe: (b) => `Best goals per match in ${b.season} (${b.value}${live(b)})`,
  },
  winner: {
    order: 7,
    icon: "🏆",
    label: () => "Winner",
    describe: (b) => `Best win rate in ${b.season} (${pct(b.value)}${live(b)})`,
  },
  attendance: {
    order: 8,
    icon: "📅",
    label: () => "Attendance",
    showRank: () => true,
    describe: (b) => `Attendance #${b.rank} in ${b.season} (${plural(b.value, "game")}${live(b)})`,
  },
  ironMan: {
    order: 9,
    icon: "💯",
    label: () => "Iron man",
    describe: (b) => `Played ${pct(b.value)} of the games in ${b.season}${live(b)}`,
  },
  midweek: {
    order: 10,
    icon: "⏰",
    label: () => "Mr. Midweek",
    describe: (b) => `Most midweek games in ${b.season} (${b.value}${live(b)})`,
  },
  weekend: {
    order: 11,
    icon: "🌅",
    label: () => "Mr. Weekend",
    describe: (b) => `Most weekend games in ${b.season} (${b.value}${live(b)})`,
  },
  streak: {
    order: 12,
    icon: "📆",
    label: () => "Never missed a week",
    showValue: (b) => `${b.value}w`,
    describe: (b) => `Longest run of consecutive weeks played in ${b.season}: ${plural(b.value, "week")}${live(b)}`,
  },
  hatTricks: {
    order: 13,
    icon: "🎩",
    label: () => "Hat-tricks",
    showValue: (b) => `×${b.value}`,
    describe: (b) => plural(b.value, "career hat-trick"),
  },
  century: {
    order: 14,
    icon: "🔥",
    label: () => "Century club",
    showValue: (b) => `${b.value}`,
    describe: (b) => `${plural(b.value, "career goal")}`,
  },
  everPresent: {
    order: 15,
    icon: "🎖️",
    label: () => "Ever-present",
    showValue: (b) => `${b.value}`,
    describe: (b) => `${plural(b.value, "career appearance")}`,
  },
  utility: {
    order: 16,
    icon: "🎪",
    label: () => "Utility +",
    describe: (b) => `Plays defence, midfield and attack (${plural(b.value, "appearance")} with a listed position)`,
  },
  allRounder: {
    order: 17,
    icon: "🔄",
    label: () => "Every position",
    describe: (b) => `Played all ${b.value} positions in ${b.season}${live(b)}`,
  },
  ownGoals: {
    order: 18,
    icon: "🤦",
    label: () => "Own-goal champion",
    describe: (b) => `Most own goals in ${b.season} (${b.value}${live(b)})`,
  },
  partnerVotes: {
    order: 19,
    icon: "🤝",
    label: () => "Most wanted partner",
    showValue: (b) => `×${b.value}`,
    describe: (b) => `Picked as "partner in crime" by ${plural(b.value, "teammate")}`,
  },
  profileComplete: {
    order: 20,
    icon: "🎨",
    label: () => "Profile complete",
    describe: () => "Filled in every profile question",
  },
  joined: {
    order: 21,
    icon: "🌱",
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
