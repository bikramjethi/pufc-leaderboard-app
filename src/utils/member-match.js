/**
 * Ties a logged-in member to a leaderboard row. The match is on the raw player name (trimmed,
 * case-insensitive), the same name the login was created for, never on the display name.
 */
export const normalizeName = (name) => String(name ?? "").trim().toLowerCase();

export const isMemberPlayer = (player, memberName) =>
  Boolean(normalizeName(memberName)) && normalizeName(player?.name) === normalizeName(memberName);
