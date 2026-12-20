/**
 * Ties a logged-in member to a leaderboard row. The match is on the raw player name (trimmed,
 * case-insensitive), the same name the login was created for, never on the display name.
 */
export const normalizeName = (name) => String(name ?? "").trim().toLowerCase();

export const isMemberPlayer = (player, memberName) =>
  Boolean(normalizeName(memberName)) && normalizeName(player?.name) === normalizeName(memberName);

/**
 * The member's row in the selected season's list, or else in their most recent season that has
 * one. Returns null when the name matches nobody (a login whose player has no stats yet).
 */
export const findMemberPlayer = (players, allSeasonData, memberName) => {
  const current = (players ?? []).find((p) => isMemberPlayer(p, memberName));
  if (current) return current;
  const seasons = Object.keys(allSeasonData ?? {}).sort((a, b) => b - a);
  for (const season of seasons) {
    const hit = (allSeasonData[season] ?? []).find((p) => isMemberPlayer(p, memberName));
    if (hit) return hit;
  }
  return null;
};
