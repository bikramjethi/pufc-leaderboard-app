/**
 * The optional "fun" details a member can add about themselves. Limits mirror the checks on the
 * member_profiles table (supabase/schema.sql); the form enforces them first for friendly errors.
 */

export const PROFILE_POSITIONS = ["GK", "CB", "LB", "RB", "CM", "LM", "RM", "ST"];

export const PROFILE_FIELDS = [
  { key: "nickname", label: "Nickname", icon: "🏷️", placeholder: "What do the lads call you?", maxLength: 30 },
  { key: "shirtNumber", label: "Shirt number", icon: "🔢", placeholder: "1 to 99", type: "number" },
  { key: "bestPosition", label: "Best position", icon: "🎯", type: "position" },
  { key: "favouriteClub", label: "Favourite club", icon: "🏟️", placeholder: "Who do you support?", maxLength: 40 },
  { key: "footballHero", label: "Football hero", icon: "🐐", placeholder: "Your all-time idol", maxLength: 40 },
  { key: "celebration", label: "Signature celebration", icon: "🕺", placeholder: "Knee slide? Siuuu?", maxLength: 40 },
  { key: "superpower", label: "Pitch superpower", icon: "⚡", placeholder: "Engine, first touch, long balls...", maxLength: 60 },
  { key: "bio", label: "One-line bio", icon: "💬", placeholder: "Say something about your game", maxLength: 140, multiline: true },
];

// Form key -> database column.
const COLUMNS = {
  nickname: "nickname",
  shirtNumber: "shirt_number",
  bestPosition: "best_position",
  favouriteClub: "favourite_club",
  footballHero: "football_hero",
  celebration: "celebration",
  superpower: "superpower",
  bio: "bio",
};

export const EMPTY_PROFILE = Object.fromEntries(PROFILE_FIELDS.map((f) => [f.key, ""]));

/** A member_profiles row (or nothing) as form values: every field a string, blanks for unset. */
export const rowToProfile = (row) =>
  Object.fromEntries(
    PROFILE_FIELDS.map(({ key }) => {
      const value = row?.[COLUMNS[key]];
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
    PROFILE_FIELDS.map(({ key, type }) => {
      const value = String(profile?.[key] ?? "").trim();
      if (!value) return [COLUMNS[key], null];
      return [COLUMNS[key], type === "number" ? Number(value) : value];
    })
  );

export const profileFilledCount = (profile) =>
  PROFILE_FIELDS.filter(({ key }) => String(profile?.[key] ?? "").trim() !== "").length;
