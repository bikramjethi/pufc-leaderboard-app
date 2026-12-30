/** Pure helpers for the Yearly Awards (member page, admin screen and tab switch). */

export const YEARLY_STATUS_LABELS = {
  draft: "Draft (admins only)",
  voting: "Voting open",
  closed: "Voting closed",
  published: "Published",
};

/** The status moves offered in Admins Corner for each status (the database refuses any other jump). */
export const YEARLY_STATUS_ACTIONS = {
  draft: [{ to: "voting", label: "Open voting", primary: true, confirm: "Open voting now? The list of awards is frozen from this moment." }],
  voting: [
    { to: "closed", label: "Stop voting", primary: true, confirm: "Stop voting now? Nobody can vote or change their vote after this." },
    { to: "draft", label: "Back to draft" },
  ],
  closed: [
    { to: "published", label: "Publish the winners", primary: true, confirm: "Publish the winners? Everyone can see them and the season is frozen." },
    { to: "voting", label: "Reopen voting" },
  ],
  published: [{ to: "closed", label: "Unpublish", confirm: "Unpublish the winners? Members stop seeing them until you publish again." }],
};

/** Who can be voted for in an award. */
export const ELIGIBILITY_OPTIONS = [
  { id: "everyone", label: "Everyone (players and members)" },
  { id: "gk", label: "Goalkeepers only" },
  { id: "rookie", label: "Rookies only (first season)" },
];

export const eligibilityLabel = (id) => ELIGIBILITY_OPTIONS.find((option) => option.id === id)?.label ?? id;

export const TAB_VISIBILITY = [
  { id: "hidden", label: "Hidden" },
  { id: "admins", label: "Admins only (test it first)" },
  { id: "everyone", label: "Everyone" },
];

export const AWARD_LABEL_MAX = 60;
export const AWARD_DESCRIPTION_MAX = 80;
export const TAB_LABEL_MAX = 40;

/** Validation message for an award being added or saved, or "" when it is fine. */
export const awardProblem = ({ emoji, label, description }) => {
  if (!String(emoji ?? "").trim()) return "Give the award an emoji.";
  if (String(emoji).trim().length > 12) return "The emoji is too long.";
  const name = String(label ?? "").trim();
  if (!name) return "Give the award a name.";
  if (name.length > AWARD_LABEL_MAX) return `The name can be at most ${AWARD_LABEL_MAX} characters.`;
  if (String(description ?? "").length > AWARD_DESCRIPTION_MAX) return `The description can be at most ${AWARD_DESCRIPTION_MAX} characters.`;
  return "";
};

/** "(who showed the most sportsman spirit)" or "" when the award has no description. */
export const bracketText = (description) => {
  const text = String(description ?? "").trim();
  return text ? `(${text})` : "";
};

/**
 * The seasons this viewer may open, newest first: not a draft, and its tab switched on for everyone (or for
 * admins, when the viewer is one). Keeping every visible year is what makes the past winners stay reachable.
 */
export const visibleYearlySeasons = (seasons, { isAdmin = false } = {}) =>
  (seasons ?? [])
    .filter((season) => season.status !== "draft")
    .filter((season) => season.tab_visibility === "everyone" || (season.tab_visibility === "admins" && isAdmin))
    .sort((a, b) => b.season_year - a.season_year);

/** { shown, adminOnly, label } for the navigation: shown when at least one season is visible to this viewer. */
export const yearlyAwardsTab = (seasons, { isAdmin = false } = {}) => {
  const visible = visibleYearlySeasons(seasons, { isAdmin });
  return {
    shown: visible.length > 0,
    adminOnly: visible.length > 0 && visible.every((season) => season.tab_visibility === "admins"),
    label: visible[0]?.tab_label || "Yearly Awards",
  };
};

/** Voting is open now: status voting and the cut-off, if any, not passed (the database decides for real). */
export const yearlyVotingOpen = (season, nowMs = Date.now()) => {
  if (season?.status !== "voting") return false;
  return !season.voting_closes_at || new Date(season.voting_closes_at).getTime() > nowMs;
};

/** { awardId: [{ player_id, player_name }] } (by name) from the candidate rows, one row per player with their award ids. */
export const groupCandidates = (rows) => {
  const byAward = {};
  (rows ?? []).forEach((row) => {
    (row.award_ids ?? []).forEach((awardId) => {
      (byAward[Number(awardId)] ??= []).push({ player_id: Number(row.player_id), player_name: row.player_name });
    });
  });
  Object.values(byAward).forEach((players) => players.sort((a, b) => a.player_name.localeCompare(b.player_name)));
  return byAward;
};

/** { awardId: [{ player_id, player_name }] } (by name) from the exclusion rows. */
export const groupExclusions = (rows) => {
  const byAward = {};
  (rows ?? []).forEach((row) => (byAward[Number(row.award_id)] ??= []).push({ player_id: Number(row.player_id), player_name: row.player_name }));
  Object.values(byAward).forEach((players) => players.sort((a, b) => a.player_name.localeCompare(b.player_name)));
  return byAward;
};

/** Every player in any list or exclusion, once, by name: the choices for "remove from every award". */
export const everyPlayer = (lists, exclusions) => {
  const seen = new Map();
  [...Object.values(lists ?? {}), ...Object.values(exclusions ?? {})].flat().forEach((player) => seen.set(player.player_id, player.player_name));
  return [...seen].map(([player_id, player_name]) => ({ player_id, player_name })).sort((a, b) => a.player_name.localeCompare(b.player_name));
};

/** A ballot ({ awardId: playerId }) from the member's saved vote rows. */
export const ballotFromVotes = (votes) =>
  Object.fromEntries((votes ?? []).map((vote) => [Number(vote.award_id), Number(vote.nominee_player_id)]));

/** The list the database wants: one { award_id, player_id } per award that has a pick. */
export const picksFromBallot = (ballot) =>
  Object.entries(ballot)
    .filter(([, playerId]) => playerId != null)
    .map(([awardId, playerId]) => ({ award_id: Number(awardId), player_id: Number(playerId) }));

/** Put (or, with a null player, take away) the pick for one award. */
export const withPick = (ballot, awardId, playerId) => {
  const next = { ...ballot };
  if (playerId == null) delete next[awardId];
  else next[awardId] = Number(playerId);
  return next;
};

export const isBallotSame = (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => (a[key] ?? null) === (b[key] ?? null));
};

export const pickedCount = (ballot) => Object.keys(ballot).length;

/**
 * The results rows (one per winner, an award with no votes once with no player) as one entry per award:
 * [{ award_id, emoji, label, description, winners: [{ player_id, player_name, photo_path, photo_updated_at, votes }] }].
 */
export const groupResults = (rows) => {
  const byAward = new Map();
  (rows ?? []).forEach((row) => {
    const id = Number(row.award_id);
    if (!byAward.has(id)) {
      byAward.set(id, { award_id: id, sort_order: row.sort_order, emoji: row.emoji, label: row.label, description: row.description, winners: [] });
    }
    if (row.player_id != null) {
      byAward.get(id).winners.push({
        player_id: Number(row.player_id),
        player_name: row.player_name,
        photo_path: row.photo_path,
        photo_updated_at: row.photo_updated_at,
        // Absent until the results function with vote counts is installed, in which case no count is shown.
        votes: row.votes == null ? null : Number(row.votes),
      });
    }
  });
  return [...byAward.values()].sort((a, b) => a.sort_order - b.sort_order || a.award_id - b.award_id);
};

/** The admin tally rows as { awardId: [{ player_id, player_name, votes, place }] }, best first. */
export const tallyByAward = (rows) => {
  const byAward = {};
  (rows ?? []).forEach((row) => {
    (byAward[Number(row.award_id)] ??= []).push({
      player_id: Number(row.player_id),
      player_name: row.player_name,
      votes: row.votes,
      place: row.place,
    });
  });
  return byAward;
};

/** { "awardId:nomineeId": ["Alice", "Bob"] }: the voters (by name) behind each nominee's votes in each award. */
export const votersByNominee = (ballots) => {
  const byKey = {};
  (ballots ?? []).forEach((row) => (byKey[`${Number(row.award_id)}:${Number(row.nominee_player_id)}`] ??= []).push(row.voter_name));
  Object.values(byKey).forEach((names) => names.sort((a, b) => a.localeCompare(b)));
  return byKey;
};

/** "3 of 13 awards" for the turnout table. */
export const turnoutSummary = (turnout) => {
  const voted = (turnout ?? []).filter((row) => row.awards_voted > 0).length;
  return { voted, total: (turnout ?? []).length };
};

/** Members for the turnout table, most recent vote first; members who have not voted come last (by name). */
export const sortTurnout = (turnout) =>
  [...(turnout ?? [])].sort((a, b) => {
    if (a.voted_at && b.voted_at) return new Date(b.voted_at) - new Date(a.voted_at);
    if (a.voted_at || b.voted_at) return a.voted_at ? -1 : 1;
    return a.voter_name.localeCompare(b.voter_name);
  });
