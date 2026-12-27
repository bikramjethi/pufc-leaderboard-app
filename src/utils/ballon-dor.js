/**
 * Ballon d'Or helpers shared by the admin screens: season settings <-> form values, validation that
 * mirrors the check constraints in supabase/schema.sql, and the status steps an admin can take.
 */

export const STATUS_LABELS = {
  draft: "Draft (admins only)",
  voting: "Voting open",
  closed: "Voting closed",
  revealing: "Revealing",
  final: "Final",
};

/** The status moves offered on the Configuration screen; revealing and final belong to the ceremony. */
export const STATUS_ACTIONS = {
  draft: [{ to: "voting", label: "Open voting", primary: true, confirm: "Open voting now? The nominee list is frozen from this moment." }],
  voting: [
    { to: "closed", label: "Stop voting", primary: true, confirm: "Stop voting now? Nobody can vote or change their vote after this, and the votes are locked for the ceremony." },
    { to: "draft", label: "Back to draft" },
  ],
  closed: [{ to: "voting", label: "Reopen voting" }],
  revealing: [],
  final: [],
};

export const seasonToForm = (row) => ({
  title: row.title ?? "",
  eligibilityPct: String(row.eligibility_pct),
  pointsFirst: String(row.points_first),
  pointsSecond: String(row.points_second),
  pointsThird: String(row.points_third),
  placesToPublish: String(row.places_to_publish),
  showVotingTab: Boolean(row.show_voting_tab),
  votingTabLabel: row.voting_tab_label ?? "",
  showResultsTab: Boolean(row.show_results_tab),
  resultsTabLabel: row.results_tab_label ?? "",
  votingClosesAt: toLocalInput(row.voting_closes_at),
});

/** Column names of ballon_dor_seasons, ready for an update. Call validateSeasonForm first. */
export const formToPatch = (form) => ({
  title: form.title.trim(),
  eligibility_pct: Number(form.eligibilityPct),
  points_first: Number(form.pointsFirst),
  points_second: Number(form.pointsSecond),
  points_third: Number(form.pointsThird),
  places_to_publish: Number(form.placesToPublish),
  show_voting_tab: form.showVotingTab,
  voting_tab_label: form.votingTabLabel.trim(),
  show_results_tab: form.showResultsTab,
  results_tab_label: form.resultsTabLabel.trim(),
  voting_closes_at: fromLocalInput(form.votingClosesAt),
});

const wholeNumber = (value, min, max) => {
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return false;
  const number = Number(text);
  return number >= min && number <= max;
};

const LABEL_MAX = 40;
const TITLE_MAX = 120;

/**
 * A readable problem with the form, or "" when it can be saved. Pass the saved season so an unchanged
 * cut-off that has already passed is not reported as a new mistake.
 */
export const validateSeasonForm = (form, season = null, nowMs = Date.now()) => {
  if (form.title.length > TITLE_MAX) return `The title can be at most ${TITLE_MAX} characters.`;
  if (!wholeNumber(form.eligibilityPct, 1, 100)) return "The qualifying percentage must be a whole number from 1 to 100.";
  if (![form.pointsFirst, form.pointsSecond, form.pointsThird].every((points) => wholeNumber(points, 0, 1000))) {
    return "Points must be whole numbers, 0 or more.";
  }
  if (!wholeNumber(form.placesToPublish, 1, 50)) return "Places to publish must be a whole number from 1 to 50.";
  // The database requires both labels, shown or not.
  const labelOk = (label) => label.trim().length >= 1 && label.trim().length <= LABEL_MAX;
  if (!labelOk(form.votingTabLabel)) return `The voting tab needs a label of 1 to ${LABEL_MAX} characters.`;
  if (!labelOk(form.resultsTabLabel)) return `The results tab needs a label of 1 to ${LABEL_MAX} characters.`;
  if (form.votingClosesAt) {
    const closes = fromLocalInput(form.votingClosesAt);
    if (!closes) return "The voting cut-off is not a valid date and time.";
    const unchanged = season && toLocalInput(season.voting_closes_at) === form.votingClosesAt;
    if (!unchanged && new Date(closes).getTime() <= nowMs) return "The voting cut-off must be a time in the future.";
  }
  return "";
};

/** True when any field differs from what is saved. */
export const isSeasonFormDirty = (form, row) => JSON.stringify(form) !== JSON.stringify(seasonToForm(row));

/**
 * The weekend and weekday cut-offs behind a built nominee list: the top attendee in each sets 100%, and
 * the minimum is that rounded up (50% of 27 is 14), same as the database. The top attendee is always a
 * nominee, so the list itself holds the tops (hand-added nominees are ignored).
 */
export const qualifyingThresholds = (nominees, pct) => {
  const built = nominees.filter((nominee) => !nominee.is_manual);
  const topWeekend = Math.max(0, ...built.map((nominee) => nominee.weekend_matches ?? 0));
  const topWeekday = Math.max(0, ...built.map((nominee) => nominee.weekday_matches ?? 0));
  const cut = (top) => Math.ceil((top * pct) / 100);
  return { topWeekend, topWeekday, minWeekend: cut(topWeekend), minWeekday: cut(topWeekday) };
};

/** "Weekend", "Weekday", "Both" or "" (a hand-added nominee) for how a nominee qualified. */
export const qualifiedVia = (nominee, thresholds) => {
  const weekend = nominee.weekend_matches > 0 && nominee.weekend_matches >= thresholds.minWeekend;
  const weekday = nominee.weekday_matches > 0 && nominee.weekday_matches >= thresholds.minWeekday;
  if (weekend && weekday) return "Both";
  if (weekend) return "Weekend";
  return weekday ? "Weekday" : "";
};

/* ---- Member side: which season and tabs are live, and the ballot --------------------------------- */

/** The season members see: the latest one that has left draft (drafts are admin only). Null when there is none. */
export const pickBallonDorSeason = (rows) =>
  (rows ?? []).filter((row) => row && row.status !== "draft").sort((a, b) => b.season_year - a.season_year)[0] ?? null;

/** Which member tabs are on for a season, with their names: { vote: { shown, label }, results: { shown, label } }. */
export const ballonDorTabs = (season) => ({
  vote: { shown: Boolean(season?.show_voting_tab), label: season?.voting_tab_label || "Vote for your Ballon d'Or" },
  results: { shown: Boolean(season?.show_results_tab), label: season?.results_tab_label || "Ballon d'Or results" },
});

export const CHOICES = [1, 2, 3];
export const CHOICE_LABELS = { 1: "1st", 2: "2nd", 3: "3rd" };

export const emptyBallot = () => ({ 1: null, 2: null, 3: null });

/** A ballot ({ 1: playerId, 2: ..., 3: ... }) from the member's saved vote rows ({ choice, nominee_player_id }). */
export const ballotFromVotes = (votes) => {
  const ballot = emptyBallot();
  (votes ?? []).forEach((vote) => {
    if (CHOICES.includes(vote.choice)) ballot[vote.choice] = Number(vote.nominee_player_id);
  });
  return ballot;
};

/**
 * Give `choice` to `playerId`. A player holds at most one choice, so picking someone who already has
 * another one moves them; picking the player who already holds this choice takes it back.
 */
export const assignChoice = (ballot, choice, playerId) => {
  const next = { ...ballot };
  const clearing = next[choice] === playerId;
  CHOICES.forEach((slot) => {
    if (next[slot] === playerId) next[slot] = null;
  });
  next[choice] = clearing ? null : playerId;
  return next;
};

export const clearChoice = (ballot, choice) => ({ ...ballot, [choice]: null });

export const isBallotComplete = (ballot) => CHOICES.every((choice) => ballot[choice] != null);

export const isBallotSame = (a, b) => CHOICES.every((choice) => a[choice] === b[choice]);

/** Which choice (1, 2 or 3) a player holds on the ballot, or null. */
export const choiceOf = (ballot, playerId) => CHOICES.find((choice) => ballot[choice] === playerId) ?? null;

/** Nominees A to Z (no ranking by stats, so nobody is nudged), narrowed by a search box. */
export const visibleNominees = (nominees, query) => {
  const needle = String(query ?? "").trim().toLowerCase();
  return [...nominees]
    .filter((nominee) => !needle || nominee.player_name.toLowerCase().includes(needle))
    .sort((a, b) => a.player_name.localeCompare(b.player_name));
};

/** The six stats on a nominee card, in the order they are shown (matches won last). */
export const NOMINEE_STATS = [
  { key: "matches_played", label: "Matches played", format: (n) => String(n.matches_played) },
  { key: "goals", label: "Goals", format: (n) => String(n.goals) },
  { key: "hat_tricks", label: "Hat-tricks", format: (n) => String(n.hat_tricks) },
  { key: "clean_sheets", label: "Clean sheets", format: (n) => String(n.clean_sheets) },
  { key: "win_pct", label: "Win %", format: (n) => `${Number(n.win_pct)}%` },
  { key: "wins", label: "Matches won", format: (n) => String(n.wins) },
];

/* ---- Admin monitoring ------------------------------------------------------------------------ */

/** Turnout among members whose login is active: { eligible, voted, pending, pct, inactive }. */
export const turnoutSummary = (voters) => {
  const active = voters.filter((voter) => voter.is_active);
  const voted = active.filter((voter) => voter.voted_at).length;
  return {
    eligible: active.length,
    voted,
    pending: active.length - voted,
    pct: active.length ? Math.round((100 * voted) / active.length) : 0,
    inactive: voters.length - active.length,
  };
};

/** Members for the monitoring table. `show` is "all", "voted" or "pending"; inactive logins are left out unless they voted. */
export const filterVoters = (voters, { query = "", show = "all" } = {}) => {
  const needle = query.trim().toLowerCase();
  return voters
    .filter((voter) => voter.is_active || voter.voted_at)
    .filter((voter) => (show === "voted" ? voter.voted_at : show === "pending" ? !voter.voted_at : true))
    .filter((voter) => !needle || voter.voter_name.toLowerCase().includes(needle));
};

/** Who named each nominee, by choice: [{ id, name, first: [names], second: [...], third: [...], total }], most named first. */
export const votesByNominee = (voters) => {
  const byId = new Map();
  const add = (id, name, slot, voter) => {
    if (id == null) return;
    if (!byId.has(id)) byId.set(id, { id, name, first: [], second: [], third: [], total: 0 });
    const row = byId.get(id);
    row[slot].push(voter.voter_name);
    row.total += 1;
  };
  voters.forEach((voter) => {
    add(voter.first_player_id, voter.first_name, "first", voter);
    add(voter.second_player_id, voter.second_name, "second", voter);
    add(voter.third_player_id, voter.third_name, "third", voter);
  });
  return [...byId.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
};

/* ---- Ceremony (admin) -------------------------------------------------------------------------- */

/**
 * Can members still vote on this season? Status "voting" and the cut-off (if any) not passed. This is
 * for showing the right screen only: the database decides with its own clock and rejects late votes.
 */
export const votingOpen = (season, nowMs = Date.now()) => {
  if (season?.status !== "voting") return false;
  return !season.voting_closes_at || new Date(season.voting_closes_at).getTime() > nowMs;
};

/** Voting is still "voting" in the database but its cut-off has passed: an admin should stop it to lock the results. */
export const cutoffPassed = (season, nowMs = Date.now()) =>
  season?.status === "voting" && Boolean(season.voting_closes_at) && new Date(season.voting_closes_at).getTime() <= nowMs;

/** The Ceremony tab only exists once voting has closed. */
export const ceremonyAvailable = (status) => ["closed", "revealing", "final"].includes(status);

/** Points, places, nominees and tie-breaks are frozen once the reveal starts (the database enforces it too). */
export const settingsLocked = (status) => status === "revealing" || status === "final";

/** "hidden", "scheduled" or "revealed" for a standings row at `nowMs`. */
export const revealState = (row, nowMs) => {
  if (!row.reveal_at) return "hidden";
  return new Date(row.reveal_at).getTime() <= nowMs ? "revealed" : "scheduled";
};

/** "2:05" or "1:02:05" for a number of milliseconds (never negative). */
export const formatCountdown = (ms) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
};

const pad = (n) => String(n).padStart(2, "0");

/** An ISO time as the value of a datetime-local input (the browser's own time zone), or "". */
export const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** A datetime-local value back to an ISO string, or null when blank or invalid. */
export const fromLocalInput = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/** Published places that are still tied, so the reveal order would depend on the alphabet. */
export const unresolvedTies = (standings) => standings.filter((row) => row.published && row.is_tied);

/* ---- Results page ------------------------------------------------------------------------------ */

/**
 * What the results page shows: the places revealed so far (best place first, so the newest reveal, the
 * lowest place number, is always on top and the winner ends up at the very top) and the places still
 * hidden (the next one to come first). `complete` is true once nothing is hidden.
 */
export const resultsView = (results, placesToPublish) => {
  const ordered = [...results].sort((a, b) => a.place - b.place);
  const revealedSet = new Set(ordered.map((row) => row.place));
  const hidden = Array.from({ length: placesToPublish }, (_, i) => i + 1).filter((place) => !revealedSet.has(place)).sort((a, b) => b - a);
  return { ordered, hidden, complete: hidden.length === 0 && ordered.length > 0, winner: ordered.find((row) => row.place === 1) ?? null };
};

/** Places in `next` that were not in `prev` (the ones to animate in). Empty on the first load (prev null). */
export const newPlaces = (prev, next) => {
  if (!prev) return new Set();
  const before = new Set(prev.map((row) => row.place));
  return new Set(next.filter((row) => !before.has(row.place)).map((row) => row.place));
};

/* ---- Awards hook-up ---------------------------------------------------------------------------- */

/**
 * The Annual Awards / Ballon d'Or badge record of a finished season: the podium (1st, 2nd, 3rd) from the
 * results, shaped like an entry of annual-awards-data.json.
 */
export const ballonDorAwardRecord = (season, results) => ({
  year: season.season_year,
  ballonDorWinners: [...results]
    .sort((a, b) => a.place - b.place)
    .slice(0, 3)
    .map((row) => ({
      playerName: row.player_name,
      playerPhoto: "",
      matchesPlayed: row.matches_played,
      goalsScored: row.goals,
      role: `${row.points} ${row.points === 1 ? "point" : "points"} in the ${season.season_year} vote`,
    })),
});

/** Static award records with the live ones laid over them: for a year both have, the live podium replaces the static one. */
export const mergeBallonDorAwards = (staticRecords, liveRecords) => {
  const live = new Map((liveRecords ?? []).map((record) => [record.year, record]));
  const merged = (staticRecords ?? []).map((record) =>
    live.has(Number(record.year)) ? { ...record, ballonDorWinners: live.get(Number(record.year)).ballonDorWinners } : record
  );
  const known = new Set(merged.map((record) => Number(record.year)));
  (liveRecords ?? []).forEach((record) => {
    if (!known.has(record.year)) merged.push({ year: record.year, goldenBootWinners: [], ballonDorWinners: record.ballonDorWinners });
  });
  return merged;
};
