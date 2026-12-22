import { PROFILE_COUNTED_TOTAL, photoFromRow, profileFilledCount, rowToProfile } from "../../utils/member-profile.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "has_login" false = flagged but no login created yet; never = login exists, never signed in. */
export const getLoginState = (row) => {
  if (!row.has_login) return "no-login";
  return row.last_sign_in_at ? "signed-in" : "never";
};

const STATE_ORDER = { "no-login": 0, never: 1, "signed-in": 2 };

/** Members who still need attention first, then the rest by most recent login. */
export const sortMemberLogins = (rows) =>
  [...rows].sort((a, b) => {
    const stateDiff = STATE_ORDER[getLoginState(a)] - STATE_ORDER[getLoginState(b)];
    if (stateDiff !== 0) return stateDiff;
    const byLogin = new Date(b.last_sign_in_at ?? 0) - new Date(a.last_sign_in_at ?? 0);
    return byLogin || a.player_name.localeCompare(b.player_name);
  });

export const summarizeMemberLogins = (rows) => {
  const counts = { total: rows.length, "no-login": 0, never: 0, "signed-in": 0 };
  rows.forEach((row) => {
    counts[getLoginState(row)] += 1;
  });
  return counts;
};

const nameKey = (name) => String(name ?? "").trim().toLowerCase();

/**
 * Adds profile progress to each login row, matched on player name: `profileFilled` of
 * `profileTotal` questions answered, and `hasPhoto`. A member with no saved profile is 0 of the
 * total with no photo. `profileRows` is null when profiles could not be loaded, so the columns
 * show "unknown" (profileFilled null) instead of a misleading 0.
 */
export const withProfileProgress = (loginRows, profileRows) => {
  const byName = new Map((profileRows ?? []).map((row) => [nameKey(row.player_name), row]));
  return loginRows.map((row) => {
    if (profileRows === null) return { ...row, profileFilled: null, profileTotal: PROFILE_COUNTED_TOTAL, hasPhoto: null };
    const profile = byName.get(nameKey(row.player_name));
    return {
      ...row,
      profileFilled: profile ? profileFilledCount(rowToProfile(profile)) : 0,
      profileTotal: PROFILE_COUNTED_TOTAL,
      hasPhoto: Boolean(photoFromRow(profile)),
    };
  });
};

/**
 * Adds visit counts to each login row, matched on player name: visits7d, visits30d, activeDays30d and
 * lastSeen. `activityRows` is null when the numbers could not be loaded (visits stay null, shown as
 * "unknown"); a member with no recorded visit gets zeros and a null lastSeen.
 */
export const withActivity = (loginRows, activityRows) => {
  const byName = new Map((activityRows ?? []).map((row) => [nameKey(row.player_name), row]));
  return loginRows.map((row) => {
    if (activityRows === null) return { ...row, visits7d: null, visits30d: null, activeDays30d: null, lastSeen: null };
    const activity = byName.get(nameKey(row.player_name));
    return {
      ...row,
      visits7d: activity?.visits_7d ?? 0,
      visits30d: activity?.visits_30d ?? 0,
      activeDays30d: activity?.active_days_30d ?? 0,
      lastSeen: activity?.last_seen ?? null,
    };
  });
};

/** Members with a login seen in the last `days` days (needs withActivity first). */
export const countSeenWithin = (rows, days, now = Date.now()) =>
  rows.filter((row) => row.has_login && row.lastSeen && now - new Date(row.lastSeen).getTime() < days * DAY_MS).length;

/** Among members who have a login (the only ones who can fill a profile): how many have started, finished, added a photo. */
export const summarizeProfiles = (rows) => {
  const members = rows.filter((row) => row.has_login && row.profileFilled !== null);
  return {
    members: members.length,
    started: members.filter((row) => row.profileFilled > 0).length,
    complete: members.filter((row) => row.profileFilled === row.profileTotal).length,
    withPhoto: members.filter((row) => row.hasPhoto).length,
  };
};

/** Names of members with a login whose profile has no answers yet, for chasing them up. */
export const namesToChase = (rows) =>
  rows.filter((row) => row.has_login && row.profileFilled === 0).map((row) => row.player_name);

export const formatLastLogin = (timestamp, now = Date.now()) => {
  if (!timestamp) return "Never";
  const days = Math.floor((now - new Date(timestamp).getTime()) / DAY_MS);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};
