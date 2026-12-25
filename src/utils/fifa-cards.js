/**
 * Rules for the FIFA-style cards: positions, stat labels, the overall (OVR) rating, tiers and form
 * checks. The ratings themselves live in the database (see supabase/rls.sql, get_fifa_cards).
 */

/** Cards show only once this many teammates have rated the player (the same 3 is in get_fifa_cards). */
export const MIN_RATERS = 3;
export const RATING_MIN = 1;
export const RATING_MAX = 99;

export const STAT_KEYS = ["pac", "sho", "pas", "dri", "def", "phy"];

export const FIFA_POSITIONS = [
  { id: "GK", label: "Goalkeeper" },
  { id: "CB", label: "Centre back" },
  { id: "LB", label: "Left back" },
  { id: "RB", label: "Right back" },
  { id: "CDM", label: "Defensive midfielder" },
  { id: "CM", label: "Central midfielder" },
  { id: "CAM", label: "Attacking midfielder" },
  { id: "LM", label: "Left midfielder" },
  { id: "RM", label: "Right midfielder" },
  { id: "LW", label: "Left winger" },
  { id: "RW", label: "Right winger" },
  { id: "SS", label: "Second striker / false 9" },
  { id: "ST", label: "Striker" },
];

const POSITION_IDS = new Set(FIFA_POSITIONS.map((position) => position.id));
export const isFifaPosition = (value) => POSITION_IDS.has(value);
export const isGoalkeeper = (position) => position === "GK";

const OUTFIELD_LABELS = { pac: "PAC", sho: "SHO", pas: "PAS", dri: "DRI", def: "DEF", phy: "PHY" };
const OUTFIELD_NAMES = { pac: "Pace", sho: "Shooting", pas: "Passing", dri: "Dribbling", def: "Defending", phy: "Physical" };
// Goalkeepers reuse the same six database columns, in this order.
const GK_LABELS = { pac: "DIV", sho: "HAN", pas: "KIC", dri: "REF", def: "SPE", phy: "POS" };
const GK_NAMES = { pac: "Diving", sho: "Handling", pas: "Kicking", dri: "Reflexes", def: "Speed", phy: "Positioning" };

/** { pac: "PAC", ... } for the position (goalkeepers get DIV, HAN, KIC, REF, SPE, POS). */
export const statLabels = (position) => (isGoalkeeper(position) ? GK_LABELS : OUTFIELD_LABELS);
/** { pac: "Pace", ... } the long names, for the rating form. */
export const statNames = (position) => (isGoalkeeper(position) ? GK_NAMES : OUTFIELD_NAMES);

// What each outfield stat covers, shown under the stat in the rating form to nudge raters to think
// about the whole stat, not one aspect of it.
const OUTFIELD_GUIDES = {
  pac: "With and without the ball",
  sho: "Power, precision and finishing",
  pas: "Distribution, through balls, crossing and long balls",
  dri: "Close control, skills and flair",
  def: "How confident are you with them guarding your backline?",
  phy: "Physicality, height, agility and on-the-ball strength",
};
/** { pac: "With and without the ball", ... } for outfield players; {} for goalkeepers (no guides yet). */
export const statGuides = (position) => (isGoalkeeper(position) ? {} : OUTFIELD_GUIDES);

const w = (pac, sho, pas, dri, def, phy) => ({ pac, sho, pas, dri, def, phy });
const WINGER = w(0.27, 0.18, 0.18, 0.3, 0.02, 0.05);
const WIDE_MID = w(0.22, 0.12, 0.24, 0.24, 0.06, 0.12);
const FULL_BACK = w(0.2, 0.03, 0.17, 0.15, 0.28, 0.17);

/**
 * How much each stat counts towards OVR for each position (each row adds up to 1). These are our own
 * weights, not EA's: the official ones are not published and use many more attributes.
 */
export const POSITION_WEIGHTS = {
  ST: w(0.2, 0.35, 0.08, 0.17, 0, 0.2),
  SS: w(0.2, 0.28, 0.17, 0.25, 0, 0.1),
  LW: WINGER,
  RW: WINGER,
  CAM: w(0.08, 0.2, 0.32, 0.28, 0.02, 0.1),
  LM: WIDE_MID,
  RM: WIDE_MID,
  CM: w(0.08, 0.12, 0.3, 0.2, 0.15, 0.15),
  CDM: w(0.06, 0.05, 0.25, 0.12, 0.3, 0.22),
  LB: FULL_BACK,
  RB: FULL_BACK,
  CB: w(0.08, 0.02, 0.08, 0.05, 0.5, 0.27),
  GK: w(0.21, 0.21, 0.05, 0.26, 0.05, 0.22),
};

const isRating = (value) => Number.isInteger(value) && value >= RATING_MIN && value <= RATING_MAX;

/** True when all six stats are whole numbers from 1 to 99. */
export const hasAllStats = (stats) => Boolean(stats) && STAT_KEYS.every((key) => isRating(stats[key]));

/** The overall rating: the position-weighted average of the six stats, rounded. Null if anything is missing. */
export const overallRating = (position, stats) => {
  const weights = POSITION_WEIGHTS[position];
  if (!weights || !hasAllStats(stats)) return null;
  return Math.round(STAT_KEYS.reduce((sum, key) => sum + stats[key] * weights[key], 0));
};

/** The stats that count most for the position (weight of 0.20 or more), in stat order. */
export const keyStats = (position) => {
  const weights = POSITION_WEIGHTS[position];
  return weights ? STAT_KEYS.filter((key) => weights[key] >= 0.2) : [];
};

export const TIERS = [
  { id: "elite", label: "Elite", min: 85 },
  { id: "gold", label: "Gold", min: 75 },
  { id: "silver", label: "Silver", min: 65 },
  { id: "bronze", label: "Bronze", min: 0 },
];

/** The tier of an overall rating (bronze below 65, silver 65-74, gold 75-84, elite 85+). */
export const tierFor = (ovr) => TIERS.find((tier) => Number(ovr) >= tier.min) ?? TIERS[TIERS.length - 1];

/**
 * The wording behind a number when rating, best first. Everyone rates against our own group, not
 * against professionals, so a typical regular is "Average" (50 to 59), not a 75.
 */
export const RATING_BANDS = [
  { id: "outstanding", min: 90, range: "90+", label: "Outstanding" },
  { id: "excellent", min: 80, range: "80 to 89", label: "Excellent" },
  { id: "very-good", min: 70, range: "70 to 79", label: "Very good" },
  { id: "good", min: 60, range: "60 to 69", label: "Good" },
  { id: "average", min: 50, range: "50 to 59", label: "Average" },
  { id: "below-average", min: 35, range: "35 to 49", label: "Below average" },
  { id: "needs-work", min: 0, range: "Under 35", label: "Needs work" },
];

/** The band a rating falls in, or null for anything that is not a whole rating from 1 to 99. */
export const ratingBandFor = (value) => {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= RATING_MIN && n <= RATING_MAX ? RATING_BANDS.find((band) => n >= band.min) : null;
};

/** True when switching between these two positions changes what the six stats mean (GK vs outfield). */
export const changesStatMeaning = (from, to) => Boolean(from) && Boolean(to) && isGoalkeeper(from) !== isGoalkeeper(to);

/** First problem with a rating about to be saved, or "" when it is fine. `stats` values may be strings from inputs. */
export const validateRating = ({ position, stats }) => {
  if (!isFifaPosition(position)) return "Pick a position first.";
  const labels = statLabels(position);
  const missing = STAT_KEYS.filter((key) => stats?.[key] === "" || stats?.[key] === null || stats?.[key] === undefined);
  if (missing.length) return `Set ${missing.map((key) => labels[key]).join(", ")} before saving.`;
  const bad = STAT_KEYS.filter((key) => !isRating(Number(stats[key])));
  if (bad.length) return `${bad.map((key) => labels[key]).join(", ")}: use a whole number from ${RATING_MIN} to ${RATING_MAX}.`;
  return "";
};

/** A form's stats (maybe strings) as numbers for the database. */
export const toNumericStats = (stats) => Object.fromEntries(STAT_KEYS.map((key) => [key, Number(stats[key])]));

/**
 * What the gallery can be sorted by. The stat options use the outfield names; goalkeepers are in
 * their own section and simply sort on the same columns.
 */
export const CARD_SORT_OPTIONS = [
  { value: "name", label: "Name (A-Z)" },
  { value: "ovr", label: "Overall (high to low)" },
  ...["pac", "sho", "pas", "dri", "def", "phy"].map((key) => ({
    value: key,
    label: `${OUTFIELD_LABELS[key]} (high to low)`,
  })),
];

/** The gallery rows split into outfield players and goalkeepers (their stats are not comparable). */
export const splitGoalkeepers = (cards) => ({
  outfield: cards.filter((card) => !isGoalkeeper(card.position)),
  goalkeepers: cards.filter((card) => isGoalkeeper(card.position)),
});

/**
 * Gallery rows (get_fifa_cards plus an `ovr` field) filtered by name and sorted. With `pinMine`
 * (the default) the viewer's own card comes first; without it, it sorts like any other card.
 */
export const sortCards = (cards, { sortKey = "ovr", search = "", myPlayerId = null, pinMine = true } = {}) => {
  const needle = String(search).trim().toLowerCase();
  const byName = (a, b) => a.player_name.localeCompare(b.player_name);
  const compare = {
    ovr: (a, b) => b.ovr - a.ovr || byName(a, b),
    name: byName,
  }[sortKey] ?? ((a, b) => b[sortKey] - a[sortKey] || byName(a, b));
  return cards
    .filter((card) => !needle || card.player_name.toLowerCase().includes(needle))
    .sort((a, b) => (pinMine ? Number(b.player_id === myPlayerId) - Number(a.player_id === myPlayerId) : 0) || compare(a, b));
};

/**
 * The placeholder cards: ratable players (get_fifa_card_waitlist rows) who do not have a card yet,
 * A to Z. Anyone already in `cards` is left out, so nobody shows twice.
 */
export const pendingCards = (waitlist, cards) => {
  const hasCard = new Set(cards.map((card) => card.player_id));
  return (waitlist ?? [])
    .filter((row) => !hasCard.has(row.player_id))
    .map((row) => ({ ...row, raters: Math.min(Number(row.raters) || 0, MIN_RATERS - 1) }))
    .sort((a, b) => a.player_name.localeCompare(b.player_name));
};

/** "Not rated yet, needs 3 ratings" / "Rated by 1 teammate, needs 2 more" for a placeholder card. */
export const waitingCaption = (raters) => {
  const n = Math.max(0, MIN_RATERS - raters);
  if (raters <= 0) return `Not rated yet, needs ${n} ratings`;
  return `Rated by ${raters} ${raters === 1 ? "teammate" : "teammates"}, needs ${n} more`;
};

/** A get_fifa_cards row with the numbers coerced and the overall rating added. */
export const withOverall = (row) => {
  const stats = Object.fromEntries(STAT_KEYS.map((key) => [key, Number(row[key])]));
  return { ...row, ...stats, raters: Number(row.raters), ovr: overallRating(row.position, stats) };
};
