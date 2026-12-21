/**
 * The threads a visitor has collapsed, kept in this browser. Threads are expanded unless their id
 * is in this list, so a new thread (or a new device) always starts expanded.
 */
const KEY = "pufc-feed-collapsed";

/** The collapsed thread ids as a Set. Anything unreadable gives an empty Set (everything expanded). */
export const loadCollapsed = (storage = window.localStorage) => {
  try {
    const parsed = JSON.parse(storage.getItem(KEY));
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => Number.isInteger(id)) : []);
  } catch {
    return new Set();
  }
};

export const saveCollapsed = (ids, storage = window.localStorage) => {
  try {
    storage.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    // storage unavailable (private mode): the choice just lasts until reload
  }
};

/** A new Set with `id` collapsed (or expanded again when it was collapsed). */
export const toggleCollapsed = (ids, id) => {
  const next = new Set(ids);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
};
