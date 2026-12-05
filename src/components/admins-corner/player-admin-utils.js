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
