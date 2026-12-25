import { normalizeName } from "../utils/member-match.js";

// Uploaded profile photos by normalised player name: { path, version }.
let photos = new Map();
const listeners = new Set();

const publish = (next) => {
  photos = next;
  listeners.forEach((listener) => listener(photos));
};

export const getPlayerPhotos = () => photos;

/** Replace everything with a fresh list from the database ({ name, photo } rows). */
export const setPlayerPhotos = (rows) =>
  publish(new Map((rows ?? []).map(({ name, photo }) => [normalizeName(name), photo])));

/** Update one player at once (after they upload or remove their photo); null removes it. */
export const setPlayerPhoto = (name, photo) => {
  const next = new Map(photos);
  if (photo) next.set(normalizeName(name), photo);
  else next.delete(normalizeName(name));
  publish(next);
};

export const subscribePlayerPhotos = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
