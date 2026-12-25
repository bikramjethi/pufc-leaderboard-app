import { overallRating } from "./fifa-cards.js";

/** What the "Rated by whom" cards can be sorted by: a rater's name, the overall rating or one stat. */
export const VOTE_SORT_OPTIONS = [
  { value: "ovr", label: "Overall (high to low)" },
  { value: "pac", label: "PAC (high to low)" },
  { value: "sho", label: "SHO (high to low)" },
  { value: "pas", label: "PAS (high to low)" },
  { value: "dri", label: "DRI (high to low)" },
  { value: "def", label: "DEF (high to low)" },
  { value: "phy", label: "PHY (high to low)" },
  { value: "rater", label: "Rater name (A-Z)" },
];

/**
 * admin_all_rating_votes rows grouped by the rated player, each with `count` (how many people rated
 * them) and its `votes`, A to Z by player name.
 */
export const groupVotesByPlayer = (votes) => {
  const byPlayer = new Map();
  (votes ?? []).forEach((vote) => {
    const entry = byPlayer.get(vote.player_id) ?? { player_id: vote.player_id, player_name: vote.player_name, votes: [] };
    entry.votes.push(vote);
    byPlayer.set(vote.player_id, entry);
  });
  return [...byPlayer.values()]
    .map((entry) => ({ ...entry, count: entry.votes.length }))
    .sort((a, b) => a.player_name.localeCompare(b.player_name));
};

/** One player's votes with an `ovr` added, ordered by `sortKey` (see VOTE_SORT_OPTIONS); ties go A to Z by rater. */
export const sortVotes = (votes, sortKey = "ovr") => {
  const withOvr = votes.map((vote) => ({ ...vote, ovr: overallRating(vote.position, vote) }));
  const byRater = (a, b) => a.rater_name.localeCompare(b.rater_name);
  const compare = sortKey === "rater" ? byRater : (a, b) => b[sortKey] - a[sortKey] || byRater(a, b);
  return withOvr.sort(compare);
};
