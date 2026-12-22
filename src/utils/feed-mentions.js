/**
 * @tags in Feed messages. The database decides who was really tagged (it reads the text, see
 * rls.sql); these helpers only show the tags and help the writer pick names. They follow the same
 * rule as the database: "@Name", any letter case, not glued to a letter or digit on either side,
 * longest name first so "@Alex Smith" is not read as "@Alex".
 */

export const MAX_TAGS = 5;
const MAX_QUERY_LENGTH = 30;
const MAX_SUGGESTIONS = 6;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Every tag found in `body`, as [{ start, end, player }] in text order (`end` exclusive, `start` at
 * the "@"). `players` is [{ player_id, player_name }].
 */
export const scanMentions = (body, players) => {
  const text = String(body ?? "");
  const named = (players ?? []).filter((player) => player?.player_name);
  if (!text.includes("@") || named.length === 0) return [];

  const byName = new Map(named.map((player) => [player.player_name.toLowerCase(), player]));
  const names = [...byName.keys()].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])@(${names.map(escapeRegex).join("|")})(?=$|[^\\p{L}\\p{N}_])`, "giu");

  return [...text.matchAll(pattern)].map((match) => {
    const start = match.index + match[1].length;
    return { start, end: start + 1 + match[2].length, player: byName.get(match[2].toLowerCase()) };
  });
};

/** The body cut into [{ text, mention }] pieces; `mention` is the tagged player or null. */
export const splitMentions = (body, players) => {
  const text = String(body ?? "");
  const pieces = [];
  let cursor = 0;
  scanMentions(text, players).forEach(({ start, end, player }) => {
    if (start > cursor) pieces.push({ text: text.slice(cursor, start), mention: null });
    pieces.push({ text: text.slice(start, end), mention: player });
    cursor = end;
  });
  if (cursor < text.length) pieces.push({ text: text.slice(cursor), mention: null });
  return pieces;
};

/** How many different people the text tags among `players` (the database allows MAX_TAGS). */
export const countTags = (body, players) => new Set(scanMentions(body, players).map(({ player }) => player.player_id)).size;

/**
 * The "@..." the writer is typing right before the caret, as { start, query }, or null. `start` is
 * the position of the "@". Names can hold spaces, so the query runs to the caret (up to 30 characters,
 * one line).
 */
export const activeMentionQuery = (text, caret) => {
  const before = String(text ?? "").slice(0, caret);
  const match = new RegExp(`(^|[^\\p{L}\\p{N}_])@([^@\\n]{0,${MAX_QUERY_LENGTH}})$`, "u").exec(before);
  if (!match) return null;
  return { start: match.index + match[1].length, query: match[2] };
};

/** Players whose name (or any word of it) starts with the query, best matches first, at most 6. */
export const suggestPlayers = (players, query, limit = MAX_SUGGESTIONS) => {
  const needle = String(query ?? "").trim().toLowerCase();
  const matches = (players ?? [])
    .map((player) => {
      const name = player.player_name.toLowerCase();
      if (name.startsWith(needle)) return { player, rank: 0 };
      if (name.split(/\s+/).some((word) => word.startsWith(needle))) return { player, rank: 1 };
      return null;
    })
    .filter(Boolean);
  return matches
    .sort((a, b) => a.rank - b.rank || a.player.player_name.localeCompare(b.player.player_name))
    .slice(0, limit)
    .map(({ player }) => player);
};

/**
 * Replaces the "@query" being typed (from `start` to `caret`) with "@Name" plus a space (unless a
 * space or punctuation already follows) and says where the caret goes.
 */
export const insertMention = (text, start, caret, name) => {
  const value = String(text ?? "");
  const after = value.slice(caret);
  const inserted = /^[\s.,!?;:)]/.test(after) ? `@${name}` : `@${name} `;
  return { text: value.slice(0, start) + inserted + after, caret: start + inserted.length };
};
