/**
 * Names of the players who qualify for a member login (flagged needs_login by an admin), A to Z,
 * each once. `profiles` are player profile rows ({ name, needsLogin }); "Others" is never a member.
 */
export const filterLoginMembers = (profiles) => {
  const byKey = new Map();
  (profiles ?? []).forEach((profile) => {
    const name = String(profile?.name ?? "").trim();
    if (!name || name === "Others" || profile.needsLogin !== true) return;
    byKey.set(name.toLowerCase(), name);
  });
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
};
