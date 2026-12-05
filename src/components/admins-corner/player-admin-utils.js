/** Pure helpers for the player admin table. No React, no network. */

export const AVAILABILITY_OPTIONS = ["ALLGAMES", "MIDWEEK", "WEEKEND", "INACTIVE", "ONLOAN"];

export const EMPTY_NEW_PLAYER = {
  name: "",
  groupAvailibility: "ALLGAMES",
  positionsText: "MID",
  isTracked: true,
  excludeFromFreshLegs: false,
};

export const normalizePositions = (value) =>
  String(value || "")
    .split(",")
    .map((pos) => pos.trim().toUpperCase())
    .filter(Boolean);

/** Stored profile -> the flat shape the table inputs edit. */
export const toAdminRow = (profile) => ({
  name: profile.name,
  groupAvailibility: profile.groupAvailibility || "ALLGAMES",
  positionsText: Array.isArray(profile.position) ? profile.position.join(", ") : "MID",
  isTracked: profile.isTracked !== false,
  excludeFromFreshLegs: profile.excludeFromFreshLegs === true,
});

/** Table row -> the shape the Supabase upserts expect. */
export const toProfile = (row) => ({
  name: String(row.name || "").trim(),
  groupAvailibility: row.groupAvailibility,
  position: normalizePositions(row.positionsText),
  isTracked: row.isTracked,
  excludeFromFreshLegs: row.excludeFromFreshLegs,
});

/** True when any editable field differs from what is stored. */
export const isRowDirty = (serverRow, row) =>
  Object.keys(serverRow).some((key) => serverRow[key] !== row[key]);

/**
 * Validate the whole table before a bulk save. Returns a message, or null when fine.
 * Names are the database key, so a duplicate would silently overwrite another player.
 */
export const findRowProblem = (rows) => {
  const seen = new Set();
  for (const row of rows) {
    const name = String(row.name || "").trim();
    if (!name) return "Every player needs a name.";
    const key = name.toLowerCase();
    if (seen.has(key)) return `Duplicate player name "${name}". Names must be unique.`;
    seen.add(key);
  }
  return null;
};

/**
 * Old names to delete after a bulk upsert: renamed rows whose previous name is not
 * now used by another row (so swapping two names never deletes live data).
 * Comparison is exact because player_name is case-sensitive in the database,
 * so a case-only rename ("joe" -> "Joe") correctly removes the old "joe" row.
 */
export const staleNamesAfterRename = (items) => {
  const trimmedName = (item) => String(item.row.name || "").trim();
  const usedNames = new Set(items.map(trimmedName));
  return items
    .filter(
      (item) =>
        item.dirty && trimmedName(item) !== item.originalName && !usedNames.has(item.originalName)
    )
    .map((item) => item.originalName);
};
