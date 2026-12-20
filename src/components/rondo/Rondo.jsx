import { useCallback, useEffect, useRef, useState } from "react";
import { config } from "../../leaderboard-config.js";
import { useRondoSuggestions } from "../../hooks/useRondoSuggestions.js";
import {
  RONDO_TIMING,
  buildGreeting,
  fillName,
  nextGapMs,
  parseTabLink,
  pickSuggestion,
} from "../../utils/rondo.js";
import "./Rondo.css";

const HIDDEN_KEY = "pufc-rondo-hidden";
const GREETED_KEY = "pufc-rondo-greeted"; // sessionStorage: say hello once per visit

const BALL_SIZE = 64;
const EDGE = 16;
const MIN_HOP_MS = 7000;
const MAX_HOP_MS = 12000;
const HOP_TRAVEL_MS = 5000;

const readFlag = (storage, key) => {
  try {
    return storage.getItem(key) === "1";
  } catch {
    return false;
  }
};
const writeFlag = (storage, key, on) => {
  try {
    if (on) storage.setItem(key, "1");
    else storage.removeItem(key);
  } catch {
    // storage unavailable (private mode): the choice just lasts until reload
  }
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A spot along the bottom strip of the screen, where the ball covers the least content. */
const randomSpot = () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const x = EDGE + Math.random() * Math.max(width - BALL_SIZE - EDGE * 2, 0);
  const y = height - BALL_SIZE - EDGE - Math.random() * 90;
  return { x: Math.round(x), y: Math.round(y) };
};
const homeSpot = () => ({
  x: Math.max(window.innerWidth - BALL_SIZE - EDGE, EDGE),
  y: Math.max(window.innerHeight - BALL_SIZE - EDGE, EDGE),
});

const RondoFace = () => (
  <svg viewBox="0 0 64 64" width={BALL_SIZE} height={BALL_SIZE} aria-hidden="true" focusable="false">
    <circle cx="32" cy="32" r="29" fill="#fff" stroke="#1d2433" strokeWidth="3" />
    <polygon points="32,8 40,14 37,23 27,23 24,14" fill="#1d2433" />
    <path d="M6 30 L14 26 L16 36 L9 41 Z M58 30 L50 26 L48 36 L55 41 Z" fill="#1d2433" />
    <g className="rondo__eyes">
      <ellipse cx="24" cy="36" rx="4.5" ry="5.5" fill="#fff" stroke="#1d2433" strokeWidth="1.5" />
      <ellipse cx="40" cy="36" rx="4.5" ry="5.5" fill="#fff" stroke="#1d2433" strokeWidth="1.5" />
      <circle cx="25" cy="37" r="2.4" fill="#1d2433" />
      <circle cx="41" cy="37" r="2.4" fill="#1d2433" />
    </g>
    <path d="M24 47 Q32 54 40 47" fill="none" stroke="#1d2433" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/**
 * Rondo: a football buddy that roams the bottom of the screen and now and then offers a tip that
 * opens a page of the app. Timers stay quiet while `paused` (a modal is open) or the tab is in the
 * background. Visitors can hide Rondo; that is remembered until they bring it back.
 *
 * Props: memberName (to greet by name), activeTab, isTabAvailable(tabId), onNavigate(tabId), paused.
 */
export const Rondo = ({ memberName = null, activeTab = null, isTabAvailable = () => true, onNavigate, paused = false }) => {
  const suggestions = useRondoSuggestions();
  const [hidden, setHidden] = useState(() => readFlag(window.localStorage, HIDDEN_KEY));
  const [bubble, setBubble] = useState(null); // { key, text, tabId } or null
  const [spot, setSpot] = useState(homeSpot);
  const [moving, setMoving] = useState(false);
  const lastTipId = useRef(null);
  const reduceMotion = useRef(prefersReducedMotion());

  // The timers read the freshest props through a ref so they are not restarted on every render.
  const latest = useRef({});
  useEffect(() => {
    latest.current = { suggestions, memberName, activeTab, isTabAvailable };
  });

  const showNext = useCallback(() => {
    const { suggestions: tips, memberName: who, activeTab: tab, isTabAvailable: available } = latest.current;
    if (!readFlag(window.sessionStorage, GREETED_KEY)) {
      writeFlag(window.sessionStorage, GREETED_KEY, true);
      setBubble({ key: "greeting", text: buildGreeting(who), tabId: null });
      return;
    }
    const tip = pickSuggestion(tips, { lastId: lastTipId.current, currentTab: tab, isTabAvailable: available });
    if (!tip) return;
    lastTipId.current = tip.id;
    setBubble({ key: `tip-${tip.id}-${Date.now()}`, text: fillName(tip.message, who), tabId: parseTabLink(tip.url) });
  }, []);

  // Schedule the next bubble whenever there is none showing and nothing is in the way. A bubble
  // that cannot be shown (page in the background, no usable tip) simply waits for the next gap.
  const [ticks, setTicks] = useState(0);
  useEffect(() => {
    if (hidden || paused || bubble || config.RONDO?.enabled === false) return undefined;
    const greeted = readFlag(window.sessionStorage, GREETED_KEY);
    const delay = greeted ? nextGapMs() : RONDO_TIMING.firstDelay;
    const timer = setTimeout(() => {
      if (!document.hidden) showNext();
      setTicks((n) => n + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [hidden, paused, bubble, ticks, showNext]);

  // A bubble fades by itself after a while.
  useEffect(() => {
    if (!bubble) return undefined;
    const timer = setTimeout(() => setBubble(null), RONDO_TIMING.bubbleLife);
    return () => clearTimeout(timer);
  }, [bubble]);

  // Wander to a new spot every so often while idle.
  useEffect(() => {
    if (hidden || bubble || paused || reduceMotion.current) return undefined;
    const hopTimer = setTimeout(() => {
      setSpot(randomSpot());
      setMoving(true);
    }, MIN_HOP_MS + Math.random() * (MAX_HOP_MS - MIN_HOP_MS));
    return () => clearTimeout(hopTimer);
  }, [hidden, bubble, paused, spot]);

  // The ball rolls while it travels, then settles.
  useEffect(() => {
    if (!moving) return undefined;
    const timer = setTimeout(() => setMoving(false), HOP_TRAVEL_MS);
    return () => clearTimeout(timer);
  }, [moving, spot]);

  // Keep the ball on screen if the window is resized.
  useEffect(() => {
    const onResize = () => setSpot(homeSpot());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const hide = () => {
    writeFlag(window.localStorage, HIDDEN_KEY, true);
    setBubble(null);
    setHidden(true);
  };
  const show = () => {
    writeFlag(window.localStorage, HIDDEN_KEY, false);
    setHidden(false);
  };

  const openTip = () => {
    if (bubble?.tabId && onNavigate) onNavigate(bubble.tabId);
    setBubble(null);
  };

  if (config.RONDO?.enabled === false) return null;

  if (hidden) {
    return (
      <button type="button" className="rondo-bring-back" onClick={show} aria-label="Bring back Rondo, your PUFC buddy">
        ⚽ Rondo
      </button>
    );
  }

  const onRight = spot.x > window.innerWidth / 2;
  const onTop = spot.y < 190;

  return (
    <div
      className={`rondo${moving ? " rondo--moving" : ""}${onRight ? " rondo--right" : ""}${onTop ? " rondo--top" : ""}`}
      style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}
    >
      {bubble ? (
        <div className="rondo__bubble" role="status" aria-live="polite" key={bubble.key}>
          <button type="button" className="rondo__close" onClick={() => setBubble(null)} aria-label="Dismiss">
            ×
          </button>
          {bubble.tabId ? (
            <button type="button" className="rondo__message rondo__message--link" onClick={openTip}>
              {bubble.text} <span aria-hidden="true">→</span>
            </button>
          ) : (
            <p className="rondo__message">{bubble.text}</p>
          )}
          <button type="button" className="rondo__hide" onClick={hide}>
            Hide Rondo
          </button>
        </div>
      ) : null}
      <button
        type="button"
        className="rondo__ball"
        onClick={() => (bubble ? setBubble(null) : showNext())}
        aria-label="Rondo, your PUFC buddy. Activate for a suggestion."
      >
        <RondoFace />
      </button>
    </div>
  );
};
