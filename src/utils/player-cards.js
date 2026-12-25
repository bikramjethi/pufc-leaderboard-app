import { isMemberPlayer, normalizeName } from "./member-match.js";
import { photoFromRow, profileFilledCount, rowToProfile } from "./member-profile.js";

/**
 * One card per player: everyone in the season's stats, plus anyone who has a saved profile but no
 * stats in this season, plus `extraNames` (e.g. Hall of Fame members who never appear in the
 * stats). `profileRows` are member_profiles rows with `player_name`.
 *
 * `loginNames` (normalised names of players flagged needs_login) decides `hasLogin`. Someone with
 * a saved profile or photo, and the signed-in member themselves, count as having a login
 * whatever the flag says, so a filled-in profile never lands among the people who cannot edit one.
 */
export const buildCardList = ({ players, profileRows, memberName, extraNames = [], loginNames = null }) => {
  const profileByName = new Map(
    (profileRows ?? []).map((row) => [normalizeName(row.player_name), rowToProfile(row)])
  );
  const photoByName = new Map(
    (profileRows ?? []).map((row) => [normalizeName(row.player_name), photoFromRow(row)])
  );
  const emptyProfile = rowToProfile(null);
  const cards = new Map();
  const withLoginInfo = (key, card) => ({
    ...card,
    hasLogin:
      Boolean(loginNames?.has(key)) ||
      card.isMe ||
      profileFilledCount(card.profile) > 0 ||
      Boolean(card.photo),
  });

  (players ?? []).forEach((player) => {
    if (!player?.name || player.name === "Others") return;
    const key = normalizeName(player.name);
    cards.set(key, withLoginInfo(key, {
      name: player.name,
      profile: profileByName.get(key) ?? emptyProfile,
      photo: photoByName.get(key) ?? null,
      stats: { goals: Number(player.goals) || 0, matches: Number(player.matches) || 0 },
      isMe: isMemberPlayer(player, memberName),
    }));
  });

  (profileRows ?? []).forEach((row) => {
    const key = normalizeName(row.player_name);
    if (!key || cards.has(key)) return;
    cards.set(key, withLoginInfo(key, {
      name: row.player_name,
      profile: profileByName.get(key),
      photo: photoByName.get(key) ?? null,
      stats: null,
      isMe: isMemberPlayer({ name: row.player_name }, memberName),
    }));
  });

  extraNames.forEach((name) => {
    const key = normalizeName(name);
    if (!key || cards.has(key)) return;
    cards.set(key, withLoginInfo(key, {
      name,
      profile: emptyProfile,
      photo: null,
      stats: null,
      isMe: isMemberPlayer({ name }, memberName),
    }));
  });

  return [...cards.values()];
};

/**
 * Splits cards into people who can fill in a profile (login) and those who cannot yet. Returns
 * null when nobody is known to have a login (flag data missing), so the caller shows one list.
 */
export const partitionByLogin = (cards) => {
  const login = cards.filter((card) => card.hasLogin);
  if (login.length === 0) return null;
  return { login, nonLogin: cards.filter((card) => !card.hasLogin) };
};

/**
 * Names offered by a "pick a player" answer: everyone in `players` plus `extraNames` (e.g. members
 * with a login who have no recent stats), except the member themselves, A to Z, each once whatever
 * the casing. A saved pick that is no longer in the list (a renamed or removed player) stays
 * selectable so opening the form never silently drops it.
 */
export const playerChoices = (players, ownName, currentValue = "", extraNames = []) => {
  const own = normalizeName(ownName);
  const names = new Map();
  [...(players ?? []).map((player) => player?.name), ...(extraNames ?? [])].forEach((name) => {
    const key = normalizeName(name);
    if (!key || name === "Others" || key === own || names.has(key)) return;
    names.set(key, String(name).trim());
  });
  if (currentValue && !names.has(normalizeName(currentValue))) {
    names.set(normalizeName(currentValue), currentValue);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
};

const SORTERS = {
  name: (a, b) => a.name.localeCompare(b.name),
  goals: (a, b) => (b.stats?.goals ?? -1) - (a.stats?.goals ?? -1) || a.name.localeCompare(b.name),
  matches: (a, b) => (b.stats?.matches ?? -1) - (a.stats?.matches ?? -1) || a.name.localeCompare(b.name),
};

export const CARD_SORT_OPTIONS = [
  { value: "name", label: "A to Z" },
  { value: "goals", label: "Most goals" },
  { value: "matches", label: "Most games" },
];

/** Search by name or nickname, optionally only filled-in profiles; the member's own card leads. */
export const filterAndSortCards = (cards, { search = "", filledOnly = false, sortKey = "name" } = {}) => {
  const term = normalizeName(search);
  const visible = cards.filter((card) => {
    if (filledOnly && profileFilledCount(card.profile) === 0) return false;
    if (!term) return true;
    return (
      normalizeName(card.name).includes(term) || normalizeName(card.profile?.nickname).includes(term)
    );
  });
  const sorter = SORTERS[sortKey] ?? SORTERS.name;
  return visible.sort((a, b) => Number(b.isMe) - Number(a.isMe) || sorter(a, b));
};
