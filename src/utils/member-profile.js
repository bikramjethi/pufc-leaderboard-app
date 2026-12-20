/**
 * The optional "fun" details a member can add about themselves. This list is the single place that
 * defines them: the My Profile form, validation, saving, the database read and the Player Cards
 * all derive from it.
 *
 * To add a question:
 *   1. Add the column to the table (supabase/schema.sql, and run an `alter table ... add column`
 *      in Supabase first, before deploying).
 *   2. Add one entry below. `column` is the database column. Limits (maxLength, number range,
 *      position list) mirror the checks on the table; the form enforces them first.
 *   3. Set `cardLabel` to also list the answer on the player's card; leave it out to collect the
 *      answer without showing it. (Nickname, shirt number, best position and bio have their own
 *      spots on the card and so have no cardLabel.)
 */

export const PROFILE_POSITIONS = ["GK", "CB", "LB", "RB", "CM", "LM", "RM", "ST"];

export const PROFILE_FIELDS = [
  { key: "nickname", column: "nickname", label: "Nickname", icon: "🏷️", placeholder: "What do the lads call you?", maxLength: 30 },
  { key: "shirtNumber", column: "shirt_number", label: "Shirt number", icon: "🔢", placeholder: "1 to 99", type: "number" },
  { key: "bestPosition", column: "best_position", label: "Best position", icon: "🎯", type: "position" },
  { key: "favouriteClub", column: "favourite_club", label: "Favourite club", icon: "🏟️", placeholder: "Who do you support?", maxLength: 40, cardLabel: "Club" },
  { key: "footballHero", column: "football_hero", label: "Football hero", icon: "🐐", placeholder: "Your all-time idol", maxLength: 40, cardLabel: "Hero" },
  { key: "celebration", column: "celebration", label: "Signature celebration", icon: "🕺", placeholder: "Knee slide? Siuuu?", maxLength: 40, cardLabel: "Celebration" },
  { key: "superpower", column: "superpower", label: "Pitch superpower", icon: "⚡", placeholder: "Engine, first touch, long balls...", maxLength: 60, cardLabel: "Superpower" },
  { key: "bio", column: "bio", label: "One-line bio", icon: "💬", placeholder: "Say something about your game", maxLength: 140, multiline: true },
];

/** The columns to select from member_profiles (always includes the player id). */
export const PROFILE_COLUMNS = ["player_id", ...PROFILE_FIELDS.map((f) => f.column)].join(",");

export const EMPTY_PROFILE = Object.fromEntries(PROFILE_FIELDS.map((f) => [f.key, ""]));

/** A member_profiles row (or nothing) as form values: every field a string, blanks for unset. */
export const rowToProfile = (row) =>
  Object.fromEntries(
    PROFILE_FIELDS.map(({ key, column }) => {
      const value = row?.[column];
      return [key, value == null ? "" : String(value)];
    })
  );

/** First problem with the form values, or "" when they are fine. */
export const validateProfile = (profile) => {
  for (const field of PROFILE_FIELDS) {
    const value = String(profile?.[field.key] ?? "").trim();
    if (!value) continue;
    if (field.maxLength && value.length > field.maxLength) {
      return `${field.label} can be at most ${field.maxLength} characters.`;
    }
    if (field.type === "number") {
      const number = Number(value);
      if (!Number.isInteger(number) || number < 1 || number > 99) {
        return `${field.label} must be a whole number from 1 to 99.`;
      }
    }
    if (field.type === "position" && !PROFILE_POSITIONS.includes(value)) {
      return `${field.label} must be one of ${PROFILE_POSITIONS.join(", ")}.`;
    }
  }
  return "";
};

/** Form values as a database row: trimmed, blanks become null (that is how a field is cleared). */
export const profileToRow = (profile) =>
  Object.fromEntries(
    PROFILE_FIELDS.map(({ key, column, type }) => {
      const value = String(profile?.[key] ?? "").trim();
      if (!value) return [column, null];
      return [column, type === "number" ? Number(value) : value];
    })
  );

export const profileFilledCount = (profile) =>
  PROFILE_FIELDS.filter(({ key }) => String(profile?.[key] ?? "").trim() !== "").length;
