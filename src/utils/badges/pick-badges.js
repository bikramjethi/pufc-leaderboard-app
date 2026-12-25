import { normalizeName } from "../member-match.js";

/**
 * The "teammates" answers on My Profile that become badges: each goes to whoever is picked by the
 * most teammates (a tie shares it). `column` is the member_profiles column, `ask` finishes
 * "named as ..." for the how-to-earn and hover text.
 */
export const PICK_BADGES = [
  { type: "partnerVotes", column: "partner_in_crime", icon: "🤝", title: "Partner in crime", ask: "their partner in crime" },
  { type: "firstPick", column: "first_pick", icon: "🛡️", title: "First pick", ask: "their captain's first pick" },
  { type: "toughGuy", column: "toughest_opponent", icon: "😤", title: "Tough guy", ask: "the toughest player to face" },
  { type: "rockAtTheBack", column: "safe_hands", icon: "🧱", title: "Rock at the back", ask: "the player who makes them feel safe at the back" },
  { type: "passKing", column: "pass_master", icon: "📨", title: "Pass King", ask: "the player whose pass they love receiving" },
];

export const PICK_BADGE_BY_TYPE = Object.fromEntries(PICK_BADGES.map((badge) => [badge.type, badge]));

// Letters and digits only, so case, spaces, dots and dashes never matter: "Rohit  Gautam" = "rohitgautam".
const squash = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const MIN_PREFIX = 3;
const MIN_EMBEDDED = 4;

const onlyOne = (names) => (new Set(names).size === 1 ? [names[0]] : []);

/** The roster name for one cleaned-up fragment (exact, then a unique first-name or prefix match), or none. */
const matchFragment = (sq, index) => {
  if (!sq) return [];
  const exact = index.filter((entry) => entry.sq === sq).map((entry) => entry.name);
  if (exact.length) return onlyOne(exact);
  if (sq.length < MIN_PREFIX) return [];
  return onlyOne(index.filter((entry) => entry.sq.startsWith(sq) || entry.first === sq).map((entry) => entry.name));
};

/** Roster names written inside the text with no separators at all ("jethirishav"), longest name first. */
const matchEmbedded = (sq, index) => {
  const found = [];
  [...index]
    .filter((entry) => entry.sq.length >= MIN_EMBEDDED && sq.includes(entry.sq))
    .sort((a, b) => b.sq.length - a.sq.length)
    .forEach((entry) => {
      if (!found.some((other) => other.sq.includes(entry.sq))) found.push(entry);
    });
  return found.map((entry) => entry.name);
};

/**
 * Which roster players an answer names. Answers come in every shape ("RISHAV", "rohit gautam",
 * "jethi,rishav,vinay", "Jethi and Rishav"), so the text is split on commas, "and", "&", "/" and new
 * lines, and each piece is matched ignoring case, spacing and punctuation: exact name first, then a
 * first name or name start that fits exactly one player. Anything ambiguous or unknown is skipped.
 * Without a roster the whole answer is taken as one name.
 */
export const matchPickedNames = (answer, rosterNames) => {
  const text = String(answer ?? "").trim();
  if (!text) return [];
  const roster = [...new Set((rosterNames ?? []).map((name) => String(name ?? "").trim()).filter(Boolean))];
  if (roster.length === 0) return [text];
  const index = roster.map((name) => ({ name, sq: squash(name), first: squash(name.split(/\s+/)[0]) })).filter((entry) => entry.sq);

  const picked = new Set();
  text.split(/[,;/&+|\n]+|\s+and\s+/i).forEach((piece) => {
    let hits = matchFragment(squash(piece), index);
    if (!hits.length) hits = piece.trim().split(/\s+/).flatMap((word) => matchFragment(squash(word), index));
    if (!hits.length) hits = matchEmbedded(squash(piece), index);
    hits.forEach((name) => picked.add(name));
  });
  return [...picked];
};

/**
 * Votes per player for one question: normalised name -> { name, count }. Each member counts once per
 * player they name, and picking yourself does not count.
 */
export const pickCounts = (rows, column, rosterNames) => {
  const votes = new Map();
  (rows ?? []).forEach((row) => {
    const self = normalizeName(row?.player_name);
    matchPickedNames(row?.[column], rosterNames).forEach((name) => {
      const key = normalizeName(name);
      if (!key || key === self) return;
      votes.set(key, { name, count: (votes.get(key)?.count ?? 0) + 1 });
    });
  });
  return votes;
};
