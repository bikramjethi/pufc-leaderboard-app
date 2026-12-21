/**
 * Which threads the visitor has already looked at, kept in the browser (nothing is sent anywhere).
 * Shape: { firstVisit: ISO time, seen: { [threadId]: ISO time of the activity they saw } }.
 */
const KEY = "pufc-feed-seen";

const fresh = () => ({ firstVisit: new Date().toISOString(), seen: {} });

const save = (state, storage) => {
  try {
    storage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage unavailable (private mode): "new" markers just reset on reload
  }
};

/** The saved state, creating (and saving) it on the first visit. A damaged value starts over. */
export const loadSeen = (storage = window.localStorage) => {
  try {
    const parsed = JSON.parse(storage.getItem(KEY));
    if (parsed && typeof parsed.firstVisit === "string" && parsed.seen && typeof parsed.seen === "object") return parsed;
  } catch {
    // fall through to a fresh state
  }
  const state = fresh();
  save(state, storage);
  return state;
};

/** The state after seeing `threadId` up to `activityAt` (never moves backwards); also saved. */
export const markSeen = (state, threadId, activityAt, storage = window.localStorage) => {
  const before = state.seen[threadId];
  if (before && new Date(before).getTime() >= new Date(activityAt).getTime()) return state;
  const next = { ...state, seen: { ...state.seen, [threadId]: activityAt } };
  save(next, storage);
  return next;
};
