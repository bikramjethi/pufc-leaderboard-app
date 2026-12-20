import { isMemberPlayer } from "./member-match.js";

const valueOf = (player, statKey) => Number(player[statKey]) || 0;

/** The player(s) closest to `mine` in one direction (+1 above, -1 below), or null if none. */
const neighbour = (others, mine, statKey, direction) => {
  const values = others
    .map((p) => valueOf(p, statKey))
    .filter((value) => (direction > 0 ? value > mine : value < mine));
  if (values.length === 0) return null;
  const target = direction > 0 ? Math.min(...values) : Math.max(...values);
  return {
    names: others.filter((p) => valueOf(p, statKey) === target).map((p) => p.name),
    gap: Math.abs(target - mine),
  };
};

/**
 * Where the member stands on one stat among the given players ("Others" excluded): their rank,
 * who is directly above them (and by how much), who is directly below, and anyone level with
 * them. `above` / `below` are null at the top / bottom of the list.
 */
export const getChase = (players, memberName, statKey = "goals") => {
  const roster = (players ?? []).filter((p) => p?.name && p.name !== "Others");
  const me = roster.find((p) => isMemberPlayer(p, memberName));
  if (!me) return null;
  const mine = valueOf(me, statKey);
  const others = roster.filter((p) => p !== me);

  return {
    statKey,
    value: mine,
    rank: 1 + others.filter((p) => valueOf(p, statKey) > mine).length,
    total: roster.length,
    above: neighbour(others, mine, statKey, 1),
    below: neighbour(others, mine, statKey, -1),
    level: others.filter((p) => valueOf(p, statKey) === mine).map((p) => p.name),
  };
};
