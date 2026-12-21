/**
 * Rating hints from the match stats we already have, shown next to a stat while rating. They are
 * context only: nothing is pre-filled. Pace, dribbling, passing and goalkeeping have no match data,
 * so they get no hint.
 *   sho: goals a game        def: clean sheets a game        phy: games played (turning up, week in week out)
 * Players with fewer than MIN_MATCHES games get no hint (too few games to say anything).
 */

export const MIN_MATCHES = 5;

const perGame = (value, matches) => (matches > 0 ? (Number(value) || 0) / matches : 0);

const HINTS = [
  { key: "sho", needs: "goals", measure: (p) => perGame(p.goals, p.matches), text: (v) => `${v.toFixed(2)} goals a game` },
  { key: "def", needs: "cleanSheets", measure: (p) => perGame(p.cleanSheets, p.matches), text: (v) => `${Math.round(v * 100)}% clean sheets` },
  { key: "phy", needs: "matches", measure: (p) => Number(p.matches) || 0, text: (v) => `${v} games played` },
];

// Which hints make sense for which positions (goalkeepers get none: the match data says nothing about them).
const HINT_POSITIONS = {
  sho: ["ST", "SS", "LW", "RW", "CAM", "LM", "RM", "CM"],
  def: ["CB", "LB", "RB", "CDM", "CM"],
  phy: ["CB", "LB", "RB", "CDM", "CM", "LM", "RM", "CAM", "LW", "RW", "SS", "ST"],
};

/** Only the hints that matter for `position`. */
export const hintsForPosition = (position, hints) =>
  Object.fromEntries(Object.entries(hints ?? {}).filter(([key]) => HINT_POSITIONS[key]?.includes(position)));

/** Share of `values` that are lower than `value`, as a whole percent (0-99). */
const percentAhead = (value, values) =>
  Math.min(99, Math.round((values.filter((other) => other < value).length / Math.max(values.length, 1)) * 100));

/**
 * { sho?, def?, phy? } hint texts for `player` ({ goals, cleanSheets, matches }) compared with the
 * squad (`allPlayers`, the same row shape). A key is missing when there is nothing useful to say.
 * Goalkeepers get no SHO hint; the goalkeeper form does not use these hints at all.
 */
export const buildRatingHints = (player, allPlayers) => {
  if (!player || (Number(player.matches) || 0) < MIN_MATCHES) return {};
  const squad = (allPlayers ?? []).filter((p) => p?.name !== "Others" && (Number(p?.matches) || 0) >= MIN_MATCHES);
  if (squad.length < 3) return {};
  return Object.fromEntries(
    HINTS.filter(({ needs }) => player[needs] !== undefined && player[needs] !== null).map(({ key, measure, text }) => {
      const value = measure(player);
      const ahead = percentAhead(value, squad.map(measure));
      return [key, `${text(value)}, ahead of ${ahead}% of the squad`];
    })
  );
};
