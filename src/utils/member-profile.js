/**
 * The optional "fun" details a member can add about themselves. This list is the single place that
 * defines them: the My Profile form, validation, saving, the database read and the Player Cards
 * all derive from it.
 *
 * To add a question:
 *   1. Add the column to the table (supabase/schema.sql, and run an `alter table ... add column`
 *      in Supabase first, before deploying).
 *   2. Add one entry below. `column` is the database column. Limits (maxLength, number range)
 *      mirror the checks on the table; the form enforces them first. `group` is one of the
 *      PROFILE_GROUPS ids and decides which section of the form it sits in.
 *   3. Set `cardLabel` to also list the answer on the player's card; leave it out to collect the
 *      answer without showing it. (Nickname, shirt number, best position and bio have their own
 *      spots on the card and so have no cardLabel.) Answers from groups other than "basics" sit
 *      under the card's "More about ..." drop-down.
 *
 * Field types: text (default), "number" (1 to 99) and "player" (pick a PUFC player; the player's
 * name is stored as text).
 */

export const PROFILE_GROUPS = [
  { id: "basics", title: "The basics" },
  { id: "pitch", title: "On the pitch", hint: "Your game, in your words." },
  { id: "teammates", title: "Your PUFC teammates", hint: "Pick the players. They will see their name lit up on your card." },
  { id: "offpitch", title: "Off the pitch" },
  { id: "banter", title: "Dressing room" },
];

export const PROFILE_FIELDS = [
  { key: "nickname", column: "nickname", group: "basics", label: "Nickname", icon: "🏷️", placeholder: "What do the lads call you?", maxLength: 30 },
  { key: "shirtNumber", column: "shirt_number", group: "basics", label: "Shirt number", icon: "🔢", placeholder: "1 to 99", type: "number" },
  { key: "bestPosition", column: "best_position", group: "basics", label: "Best position", icon: "🎯", placeholder: "Striker, sweeper, anywhere I'm needed", maxLength: 30 },
  { key: "favouriteClub", column: "favourite_club", group: "basics", label: "Favourite club", icon: "🏟️", placeholder: "Who do you support?", maxLength: 40, cardLabel: "Club" },
  { key: "footballHero", column: "football_hero", group: "basics", label: "Football hero", icon: "🐐", placeholder: "Your all-time idol", maxLength: 40, cardLabel: "Hero" },
  { key: "celebration", column: "celebration", group: "basics", label: "Signature celebration", icon: "🕺", placeholder: "Knee slide? Siuuu?", maxLength: 40, cardLabel: "Celebration" },
  { key: "superpower", column: "superpower", group: "basics", label: "Pitch superpower", icon: "⚡", placeholder: "Engine, first touch, long balls...", maxLength: 60, cardLabel: "Superpower" },
  { key: "bio", column: "bio", group: "basics", label: "One-line bio", icon: "💬", placeholder: "Say something about your game", maxLength: 140, multiline: true },

  { key: "signatureMove", column: "signature_move", group: "pitch", label: "Signature move", icon: "🎬", placeholder: "Rabona, nutmeg, long shot?", maxLength: 40, cardLabel: "Signature move" },
  { key: "bestGoal", column: "best_goal", group: "pitch", label: "Best goal you've scored at PUFC", icon: "🥅", placeholder: "Tell the story: when, who set it up, how it went in", maxLength: 140, multiline: true, cardLabel: "Best PUFC goal" },
  { key: "worstMiss", column: "worst_miss", group: "pitch", label: "Worst miss ever", icon: "🙈", placeholder: "The open goal that wasn't", maxLength: 100, multiline: true, cardLabel: "Worst miss" },
  { key: "commentatorLine", column: "commentator_line", group: "pitch", label: "What the commentator would say about you", icon: "🎙️", placeholder: "Runs like an engine, finishes like a prayer", maxLength: 100, multiline: true, cardLabel: "Commentator says" },
  { key: "threeWords", column: "three_words", group: "pitch", label: "Your game in 3 words", icon: "🧩", placeholder: "Tireless, direct, loud", maxLength: 30, cardLabel: "Game in 3 words" },

  { key: "partnerInCrime", column: "partner_in_crime", group: "teammates", label: "Partner in crime: who do you click with best on the pitch?", icon: "🤝", type: "player", maxLength: 60, cardLabel: "Partner in crime" },
  { key: "passMaster", column: "pass_master", group: "teammates", label: "Whose pass do you love receiving?", icon: "📨", type: "player", maxLength: 60, cardLabel: "Loves a pass from" },
  { key: "toughestOpponent", column: "toughest_opponent", group: "teammates", label: "Toughest player to face", icon: "😤", type: "player", maxLength: 60, cardLabel: "Toughest to face" },
  { key: "firstPick", column: "first_pick", group: "teammates", label: "Captain's first pick: who do you choose first?", icon: "🛡️", type: "player", maxLength: 60, cardLabel: "First pick" },
  { key: "safeHands", column: "safe_hands", group: "teammates", label: "Who makes you feel safe at the back?", icon: "🧱", type: "player", maxLength: 60, cardLabel: "Rock at the back" },

  { key: "warmupSong", column: "warmup_song", group: "offpitch", label: "Warm-up song", icon: "🎧", placeholder: "What's on before kickoff?", maxLength: 60, cardLabel: "Warm-up song" },
  { key: "postMatchOrder", column: "post_match_order", group: "offpitch", label: "Post-match order", icon: "🍕", placeholder: "Chai, pizza, biryani?", maxLength: 40, cardLabel: "After the game" },
  { key: "superstition", column: "superstition", group: "offpitch", label: "Pre-match superstition", icon: "🧦", placeholder: "Same socks, same breakfast?", maxLength: 60, cardLabel: "Superstition" },
  { key: "dreamFive", column: "dream_five", group: "offpitch", label: "Dream five-a-side", icon: "🌍", placeholder: "Three famous players you'd want on your team", maxLength: 80, cardLabel: "Dream five-a-side" },
  { key: "bucketList", column: "bucket_list", group: "offpitch", label: "Football bucket list", icon: "🏆", placeholder: "Win a title, hit a hat trick, play abroad?", maxLength: 80, cardLabel: "Bucket list" },

  { key: "funniestMoment", column: "funniest_moment", group: "banter", label: "Funniest PUFC moment", icon: "😂", placeholder: "Your favourite memory with the group", maxLength: 140, multiline: true, cardLabel: "Funniest moment" },
  { key: "dressingRoomRole", column: "dressing_room_role", group: "banter", label: "Your dressing room role", icon: "📣", placeholder: "Joker, motivator, complainer, silent type?", maxLength: 40, cardLabel: "Dressing room role" },
];

/** The fields grouped for the form, in PROFILE_GROUPS order (empty groups left out). */
export const PROFILE_SECTIONS = PROFILE_GROUPS.map((group) => ({
  ...group,
  fields: PROFILE_FIELDS.filter((field) => field.group === group.id),
})).filter((section) => section.fields.length > 0);

/**
 * The columns to select from member_profiles: the player id, every question, and the photo
 * columns. The photo is not a question (it has its own upload control), so it is not in
 * PROFILE_FIELDS; read it with photoFromRow.
 */
export const PROFILE_COLUMNS = [
  "player_id",
  ...PROFILE_FIELDS.map((f) => f.column),
  "photo_path",
  "photo_updated_at",
].join(",");

/** { path, version } for a member_profiles row that has an uploaded photo, otherwise null. */
export const photoFromRow = (row) =>
  row?.photo_path ? { path: row.photo_path, version: row.photo_updated_at ?? "" } : null;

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

/**
 * Questions that count towards "profile complete". Best position is left out: an admin sets each
 * player's official position, so a member may not be able to fill it in.
 */
const COUNTED_FIELDS = PROFILE_FIELDS.filter(({ key }) => key !== "bestPosition");
export const PROFILE_COUNTED_TOTAL = COUNTED_FIELDS.length;

export const profileFilledCount = (profile) =>
  COUNTED_FIELDS.filter(({ key }) => String(profile?.[key] ?? "").trim() !== "").length;

/**
 * Profile completion: every counted question plus the uploaded photo, one point each. `photo` is
 * { path, version } (see photoFromRow) or null. `pct` is rounded down, so it only reads 100 when
 * `complete` is true. Date of birth is private and not part of the public profile, so it is not counted.
 */
export const profileCompletion = (profile, photo) => {
  const total = PROFILE_COUNTED_TOTAL + 1;
  const filled = profileFilledCount(profile) + (photo ? 1 : 0);
  return { filled, total, pct: Math.floor((filled / total) * 100), complete: filled === total };
};
