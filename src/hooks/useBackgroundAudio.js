import { useCallback, useEffect, useRef, useState } from "react";
import { config } from "../leaderboard-config.js";

const PREF_KEY = "pufc-audio-v1"; // "on" | "off": what the visitor chose last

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

/**
 * Background music for the whole site (config.AUDIO). Nothing shows or downloads until the file at
 * `AUDIO.src` exists, so the feature can stay enabled with no audio added yet.
 *
 * Browsers refuse to play sound before the visitor has touched the page, so when music is wanted
 * (the visitor's saved choice, else AUDIO.defaultOn) it starts right away if allowed, and otherwise
 * on their first completed tap, click or key press. The music pauses while the tab is hidden.
 * Returns { available, on, waiting, toggle }: `on` is what the visitor wants; `waiting` means it is
 * wanted but the browser has not allowed sound yet (the header button pulses to say so).
 */
export const useBackgroundAudio = () => {
  const settings = config.AUDIO;
  const src = settings?.enabled && settings?.src ? settings.src : "";
  const volume = Math.min(1, Math.max(0, Number(settings?.volume ?? 0.3)));
  const [available, setAvailable] = useState(false);
  const [waiting, setWaiting] = useState(false); // wanted, but the browser is holding it until a touch
  const [on, setOn] = useState(() => (readPref() ?? (settings?.defaultOn === false ? "off" : "on")) === "on");
  const audioRef = useRef(null);

  useEffect(() => {
    if (!src) return undefined;
    let cancelled = false;
    audioFileExists(src).then((exists) => {
      if (!cancelled) setAvailable(exists);
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!available) return undefined;
    if (!audioRef.current) {
      const audio = new Audio(src);
      audio.loop = true;
      audio.preload = "none";
      audio.volume = volume;
      audioRef.current = audio;
    }
    const audio = audioRef.current;
    if (!on) {
      audio.pause();
      setWaiting(false);
      return undefined;
    }

    // The earliest event that counts as a gesture: pointerdown / mousedown for a mouse, but only a
    // finished tap (pointerup / touchend / click) on touch screens. A failed attempt is harmless.
    const events = ["pointerdown", "mousedown", "pointerup", "touchend", "click", "keydown"];
    let active = true; // false once this effect is cleaned up, so late callbacks do nothing
    const stopWaiting = () => events.forEach((name) => window.removeEventListener(name, startOnTouch));
    function startOnTouch() {
      if (!active) return;
      audio.play().then(() => {
        stopWaiting();
        if (active) setWaiting(false);
      }, () => {}); // still blocked: keep waiting for the next touch
    }
    audio.play().then(
      () => {
        if (active) setWaiting(false);
      },
      () => {
        if (!active) return;
        setWaiting(true);
        events.forEach((name) => window.addEventListener(name, startOnTouch));
      }
    );

    const onVisibility = () => {
      if (document.hidden) audio.pause();
      else audio.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      stopWaiting();
      document.removeEventListener("visibilitychange", onVisibility);
      audio.pause();
    };
  }, [available, on, src, volume]);

  const toggle = useCallback(() => {
    setOn((current) => {
      writePref(current ? "off" : "on");
      return !current;
    });
  }, []);

  return { available, on, waiting, toggle };
};
