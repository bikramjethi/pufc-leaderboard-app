/**
 * Shared helpers for the "rotating goalkeeper" match flag.
 *
 * When a team uses a rotating GK (team1RotatingGoalie / team2RotatingGoalie),
 * no single player should be entered with position "GK" for that team --
 * the keeper duty rotates, so individual rows should carry their outfield
 * position (with `rotatedGoalie: true` on whoever was in goal for a spell).
 *
 * Match Entry doesn't block the opposite from happening: a team can have
 * rotatingGoalie checked AND still have a player saved with position "GK".
 * That's a data-entry mistake, not a valid state, and it used to cause that
 * player to be silently dropped from the field view entirely (see
 * FieldViewModal / WeeklyTeams). This module gives every view a single
 * place to detect the mistake so it can be flagged instead of hidden.
 */

// Team entries are matched to team1Rotating/team2Rotating by position in
// Object.entries(match.attendance), matching the existing convention in
// FieldViewModal.jsx and WeeklyTeams.jsx.
export function getRotatingGkConflictTeams(match) {
  if (!match?.attendance) return [];
  const team1Rotating = !!match.team1RotatingGoalie;
  const team2Rotating = !!match.team2RotatingGoalie;
  const teamEntries = Object.entries(match.attendance);

  return teamEntries
    .filter(([, players], index) => {
      const isRotating = index === 0 ? team1Rotating : team2Rotating;
      if (!isRotating || !Array.isArray(players)) return false;
      return players.some((p) => (p?.position || "").toUpperCase() === "GK");
    })
    .map(([teamColor]) => teamColor);
}

export function hasRotatingGkPositionConflict(match) {
  return getRotatingGkConflictTeams(match).length > 0;
}
