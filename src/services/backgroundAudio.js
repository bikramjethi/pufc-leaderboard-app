import { config } from "../leaderboard-config.js";

/**
 * The site's one background-music player (config.AUDIO), shared by the entry screen and the header
 * speaker button. Nothing shows or downloads until a non-empty audio file exists at `AUDIO.src`.
 *
 * Browsers refuse sound until the visitor has touched the page, so music that is wanted starts at
 * once if allowed, and otherwise on the first tap, click or key press. Every start is called
 * straight from the gesture's own handler, which iOS Safari insists on.
 * State: `available` (file exists), `on` (what the visitor wants), `waiting` (wanted, but the
 * browser is still holding it until a touch).
 */

const PREF_KEY = "pufc-audio-v1"; // "on" | "off": what the visitor chose last
// The earliest events that count as a gesture. A failed attempt on the others is harmless.
const GESTURE_EVENTS = ["pointerdown", "mousedown", "pointerup", "touchend", "click", "keydown"];

const readPref = () => {
  try {
    const value = localStorage.getItem(PREF_KEY);
    return value === "on" || value === "off" ? value : null;
  } catch {
    return null;
  }
};

const writePref = (value) => {
  try {
    localStorage.setItem(PREF_KEY, value);
  } catch {
    // Storage blocked: the choice just lasts until the page is closed.
  }
};

/** True when `src` really is a non-empty audio file. A missing file on this site comes back as the app's HTML page, so the status code is not enough. */
const audioFileExists = async (src) => {
  try {
    const response = await fetch(src, { method: "HEAD" });
    const isAudio = /^(audio\/|application\/ogg)/i.test(response.headers.get("content-type") ?? "");
    const isEmpty = response.headers.get("content-length") === "0"; // empty placeholder file
    return response.ok && isAudio && !isEmpty;
  } catch {
    return false;
  }
};

const listeners = new Set();
let state = { available: false, on: true, waiting: false };
let audio = null;
let initialised = false;
let startedByTouchAt = 0; // when a waiting tap last started the music

const setState = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

const wantedByDefault = () => readPref() ?? (config.AUDIO?.defaultOn === false ? "off" : "on");

const stopWaiting = () => GESTURE_EVENTS.forEach((name) => window.removeEventListener(name, onGesture));
const startWaiting = () => GESTURE_EVENTS.forEach((name) => window.addEventListener(name, onGesture));

function onGesture() {
  if (!audio || !state.on) return;
  audio.play().then(() => {
    stopWaiting();
    startedByTouchAt = Date.now();
    setState({ waiting: false });
  }, () => {}); // still blocked: keep waiting for the next touch
}

/** Plays now. Must be called synchronously from a gesture handler (or at load, where it may be refused). */
const play = () => {
  if (!audio || !state.on) return;
  audio.play().then(() => {
    stopWaiting();
    setState({ waiting: false });
  }, () => {
    if (!state.on) return;
    setState({ waiting: true });
    startWaiting();
  });
};

export const subscribeBackgroundAudio = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getBackgroundAudioState = () => state;

/** Checks for the file and, if it is there and wanted, starts the music. Safe to call repeatedly. */
export const initBackgroundAudio = () => {
  if (initialised) return;
  const settings = config.AUDIO;
  if (!settings?.enabled || !settings?.src) return;
  initialised = true;
  setState({ on: wantedByDefault() === "on" });

  document.addEventListener("visibilitychange", () => {
    if (!audio) return;
    if (document.hidden) audio.pause();
    else if (state.on && !state.waiting) audio.play().catch(() => {});
  });

  audioFileExists(settings.src).then((exists) => {
    if (!exists) return;
    audio = new Audio(settings.src);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = Math.min(1, Math.max(0, Number(settings.volume ?? 0.3)));
    setState({ available: true });
    play();
  });
};

/** The entry screen's tap: the visitor wants the experience, so start the music if it is wanted. */
export const startBackgroundAudio = () => play();

/** The header speaker button. */
export const toggleBackgroundAudio = () => {
  // The same tap that just started the music (a press on this very button) must not switch it off.
  if (state.on && Date.now() - startedByTouchAt < 600) return;
  const next = !state.on;
  writePref(next ? "on" : "off");
  setState({ on: next, waiting: false });
  if (next) {
    play();
  } else {
    stopWaiting();
    audio?.pause();
  }
};
