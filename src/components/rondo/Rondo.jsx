import { useCallback, useEffect, useRef, useState } from "react";
import { config } from "../../leaderboard-config.js";
import { useRondoContent } from "../../hooks/useRondoContent.js";
import { useRondoMemberFacts } from "../../hooks/useRondoMemberFacts.js";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { buildBirthdayTip, dayKey, pickContextTip } from "../../utils/rondo-context.js";
import {
  buildGreeting,
  clampSpot,
  fillName,
  parseSavedRatio,
  parseTabLink,
  pickSuggestion,
  ratioToSpot,
  spotToRatio,
  timingMs,
} from "../../utils/rondo.js";
import "./Rondo.css";

const HIDDEN_KEY = "pufc-rondo-hidden";
const GREETED_KEY = "pufc-rondo-greeted"; // sessionStorage: say hello once per visit
const POSITION_KEY = "pufc-rondo-position"; // where the visitor dropped Rondo (fractions of the screen)
const CELEBRATION_KEY = "pufc-rondo-celebration"; // localStorage: the day the admin-set birthday message was last said
const BIRTHDAY_KEY = "pufc-rondo-birthday"; // localStorage: the day the birthday wish was last shown
const MOBILE_QUERY = "(max-width: 768px)"; // the app's phone breakpoint: no automatic bubbles here
const HIDE_UNTIL_KEY = "pufc-rondo-hide-until"; // localStorage: epoch ms until which this device hides Rondo
const HIDE_FOR_MS = 60 * 60 * 1000; // "Hide Rondo" lasts one hour
const DRAG_THRESHOLD_PX = 5; // less movement than this is a click, not a drag

const BALL_SIZE = 80;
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

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight, ball: BALL_SIZE, edge: EDGE });

const readPinnedSpot = () => {
  try {
    const ratio = parseSavedRatio(window.localStorage.getItem(POSITION_KEY));
    return ratio ? ratioToSpot(ratio, viewport()) : null;
  } catch {
    return null;
  }
};
const savePinnedSpot = (spot) => {
  try {
    window.localStorage.setItem(POSITION_KEY, JSON.stringify(spotToRatio(spot, viewport())));
  } catch {
    // storage unavailable: the spot just lasts until reload
  }
};
const clearPinnedSpot = () => {
  try {
    window.localStorage.removeItem(POSITION_KEY);
  } catch {
    // nothing to clear
  }
};

/** Epoch ms until which Rondo stays hidden, or 0 when it is not hidden (nothing saved, or the hour is over). */
const readHiddenUntil = () => {
  try {
    const until = Number(window.localStorage.getItem(HIDE_UNTIL_KEY));
    return until > Date.now() ? until : 0;
  } catch {
    return 0;
  }
};
const saveHiddenUntil = (until) => {
  try {
    window.localStorage.setItem(HIDE_UNTIL_KEY, String(until));
  } catch {
    // storage unavailable: Rondo just stays hidden until the page is reloaded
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
    <defs>
      <radialGradient id="rondo-shine" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="0.7" stopColor="#eef3ff" />
        <stop offset="1" stopColor="#c7d4f5" />
      </radialGradient>
      <linearGradient id="rondo-hot" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ff2d75" />
        <stop offset="1" stopColor="#ff9f1a" />
      </linearGradient>
      <linearGradient id="rondo-cool" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#00d4ff" />
        <stop offset="1" stopColor="#3d5afe" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="url(#rondo-shine)" stroke="#14213d" strokeWidth="3" />
    <polygon points="32,7 41,13.5 37.5,23.5 26.5,23.5 23,13.5" fill="url(#rondo-hot)" stroke="#14213d" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M5 29 L14 25 L16.5 36 L8.5 42 Z M59 29 L50 25 L47.5 36 L55.5 42 Z" fill="url(#rondo-cool)" stroke="#14213d" strokeWidth="1.5" strokeLinejoin="round" />
    <ellipse cx="14.5" cy="45" rx="4.4" ry="2.8" fill="#ff5c93" opacity="0.6" />
    <ellipse cx="49.5" cy="45" rx="4.4" ry="2.8" fill="#ff5c93" opacity="0.6" />
    <g className="rondo__eyes">
      <ellipse cx="23" cy="36" rx="5.6" ry="6.8" fill="#fff" stroke="#14213d" strokeWidth="1.8" />
      <ellipse cx="41" cy="36" rx="5.6" ry="6.8" fill="#fff" stroke="#14213d" strokeWidth="1.8" />
      <circle cx="24.2" cy="37.2" r="3.3" fill="#14213d" />
      <circle cx="42.2" cy="37.2" r="3.3" fill="#14213d" />
      <circle cx="25.4" cy="35.6" r="1.2" fill="#fff" />
      <circle cx="43.4" cy="35.6" r="1.2" fill="#fff" />
    </g>
    <path d="M22 47 Q32 58.5 42 47 Z" fill="#14213d" stroke="#14213d" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M27.5 51.4 Q32 55.4 36.5 51.4 Q32 49.4 27.5 51.4 Z" fill="#ff5c6c" />
  </svg>
);

/**
 * Rondo: a football buddy that roams the bottom of the screen and now and then offers a tip that
 * opens a page of the app. Timers stay quiet while `paused` (a modal is open) or the tab is in the
 * background. A visitor can hide Rondo for one hour with the × on the ball (remembered on that device); an admin
 * can switch it off for everyone in config.
 *
 * Props: memberName (to greet by name), userId (the signed-in login, for birthday and profile tips),
 * players (the leaderboard rows, for the catch-up tip), activeTab, isTabAvailable(tabId),
 * onNavigate(tabId), onToggleTheme (for the light/dark mode tip), paused, yearReview ({ year, onOpen },
 * or null): when set, every bubble carries a "Your <year> year in review" row, and clicking Rondo
 * always shows a bubble so the row is always reachable. celebration ({ key, rondo }, or null) is today's
 * admin-set birthday message, said once a day.
 */
export const Rondo = ({
  memberName = null,
  userId = null,
  players = [],
  activeTab = null,
  isTabAvailable = () => true,
  onNavigate,
  onToggleTheme,
  paused = false,
  yearReview = null,
  celebration = null,
}) => {
  const { ready, suggestions, greeting, labels, smartTips, firstDelaySeconds, tipGapSeconds, bubbleSeconds } =
    useRondoContent();
  const facts = useRondoMemberFacts({ userId, activeTab });
  const isMobile = useMediaQuery(MOBILE_QUERY);
  // Rondo used to be hideable: forget any old "hidden" choice so those visitors get Rondo back.
  useEffect(() => writeFlag(window.localStorage, HIDDEN_KEY, false), []);
  const [hiddenUntil, setHiddenUntil] = useState(readHiddenUntil); // 0 = visible
  const hidden = hiddenUntil > 0;
  const [bubble, setBubble] = useState(null); // { key, text, tabId } or null
  // A spot the visitor dropped Rondo on is "pinned": Rondo stays there and no longer roams.
  const [pinned, setPinned] = useState(() => readPinnedSpot() !== null);
  const [spot, setSpot] = useState(() => readPinnedSpot() ?? homeSpot());
  const [moving, setMoving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null); // { startX, startY, originX, originY, moved } while a pointer is down
  const justDragged = useRef(false); // swallows the click that follows a drag
  const lastTipId = useRef(null);
  const shownContextTips = useRef([]); // page-specific tips already shown this visit
  const reduceMotion = useRef(prefersReducedMotion());

  // The timers read the freshest props through a ref so they are not restarted on every render.
  const latest = useRef({});
  useEffect(() => {
    latest.current = { celebration, hasYearReview: Boolean(yearReview), suggestions, greeting, smartTips, facts, players, memberName, activeTab, isTabAvailable, onToggleTheme };
  });

  const showNext = useCallback(() => {
    const {
      celebration: party,
      suggestions: tips,
      greeting: hello,
      smartTips: smart,
      facts: memberFacts,
      players: board,
      memberName: who,
      activeTab: tab,
      isTabAvailable: available,
    } = latest.current;
    // A date an admin set up in Birthdays: Rondo says its message once a day on this device, for guests too.
    // It counts as the hello and replaces the member's own date-of-birth wish so two birthday bubbles never stack.
    if (party?.rondo) {
      let lastParty = null;
      try {
        lastParty = window.localStorage.getItem(CELEBRATION_KEY);
      } catch {
        // storage unavailable: the message may repeat on each visit that day
      }
      if (lastParty !== party.key) {
        try {
          window.localStorage.setItem(CELEBRATION_KEY, party.key);
          window.localStorage.setItem(BIRTHDAY_KEY, dayKey());
        } catch {
          // see above
        }
        writeFlag(window.sessionStorage, GREETED_KEY, true);
        setBubble({ key: "celebration", text: party.rondo, tabId: null });
        return true;
      }
    }
    // On a member's birthday the next bubble is the birthday wish (once a day per device), whether or
    // not Rondo has said hello yet: a visitor who signs in later still gets it.
    let lastShownDay = null;
    try {
      lastShownDay = window.localStorage.getItem(BIRTHDAY_KEY);
    } catch {
      // storage unavailable: the wish may repeat on each visit that day
    }
    const birthday = buildBirthdayTip({
      memberName: who,
      dateOfBirth: memberFacts?.dateOfBirth,
      smartTips: smart,
      lastShownDay,
    });
    if (birthday) {
      try {
        window.localStorage.setItem(BIRTHDAY_KEY, dayKey());
      } catch {
        // see above
      }
      writeFlag(window.sessionStorage, GREETED_KEY, true); // the wish counts as the hello
      setBubble({ key: "birthday", text: birthday.text, tabId: null });
      return true;
    }
    if (!readFlag(window.sessionStorage, GREETED_KEY)) {
      writeFlag(window.sessionStorage, GREETED_KEY, true);
      setBubble({ key: "greeting", text: buildGreeting(who, hello), tabId: null });
      return true;
    }
    // A tip that belongs to the page the visitor is on (empty profile, someone to catch) comes first.
    const contextTip = pickContextTip({
      tab,
      memberName: who,
      facts: memberFacts,
      players: board,
      smartTips: smart,
      shown: shownContextTips.current,
      isTabAvailable: available,
    });
    if (contextTip) {
      shownContextTips.current = [...shownContextTips.current, contextTip.id];
      setBubble({ key: `context-${contextTip.id}-${Date.now()}`, text: contextTip.text, tabId: contextTip.tabId, action: null });
      return true;
    }
    const tip = pickSuggestion(tips, {
      lastId: lastTipId.current,
      currentTab: tab,
      isTabAvailable: available,
      isActionAvailable: (action) => action === "theme" && Boolean(latest.current.onToggleTheme),
    });
    if (!tip) return false;
    lastTipId.current = tip.id;
    setBubble({
      key: `tip-${tip.id}-${Date.now()}`,
      text: fillName(tip.message, who),
      tabId: tip.action ? null : parseTabLink(tip.url),
      action: tip.action ?? null,
    });
    return true;
  }, []);

  // Schedule the next bubble whenever there is none showing and nothing is in the way. A bubble
  // that cannot be shown (page in the background, no usable tip) simply waits for the next gap.
  const [ticks, setTicks] = useState(0);
  useEffect(() => {
    // Wait for the saved timing, so a changed first delay or gap applies from the very first bubble.
    // (and for the member's birthday lookup, so the birthday wish is not missed).
    // On mobile Rondo never pops up by itself (it crowds the small screen); tapping the ball still works.
    if (!ready || !facts.ready || paused || hidden || bubble || isMobile || config.RONDO?.enabled === false) return undefined;
    const greeted = readFlag(window.sessionStorage, GREETED_KEY);
    const delay = timingMs(greeted ? "tipGapSeconds" : "firstDelaySeconds", greeted ? tipGapSeconds : firstDelaySeconds);
    const timer = setTimeout(() => {
      if (!document.hidden) showNext();
      setTicks((n) => n + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [ready, facts.ready, paused, hidden, bubble, isMobile, ticks, showNext, firstDelaySeconds, tipGapSeconds]);
  // Bring Rondo back by itself once the hour is up, even if the page stays open.
  useEffect(() => {
    if (!hidden) return undefined;
    const timer = setTimeout(() => setHiddenUntil(0), Math.max(hiddenUntil - Date.now(), 0));
    return () => clearTimeout(timer);
  }, [hidden, hiddenUntil]);

  // A bubble fades by itself after a while.
  useEffect(() => {
    if (!bubble) return undefined;
    const timer = setTimeout(() => setBubble(null), timingMs("bubbleSeconds", bubbleSeconds));
    return () => clearTimeout(timer);
  }, [bubble, bubbleSeconds]);

  // Wander to a new spot every so often while idle.
  useEffect(() => {
    if (bubble || paused || hidden || pinned || dragging || reduceMotion.current) return undefined;
    const hopTimer = setTimeout(() => {
      setSpot(randomSpot());
      setMoving(true);
    }, MIN_HOP_MS + Math.random() * (MAX_HOP_MS - MIN_HOP_MS));
    return () => clearTimeout(hopTimer);
  }, [bubble, paused, hidden, pinned, dragging, spot]);

  // The ball rolls while it travels, then settles.
  useEffect(() => {
    if (!moving) return undefined;
    const timer = setTimeout(() => setMoving(false), HOP_TRAVEL_MS);
    return () => clearTimeout(timer);
  }, [moving, spot]);

  // Keep the ball on screen if the window is resized.
  useEffect(() => {
    const onResize = () => setSpot((current) => (pinned ? readPinnedSpot() ?? homeSpot() : clampSpot(current, viewport())));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [pinned]);

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    drag.current = { startX: event.clientX, startY: event.clientY, originX: spot.x, originY: spot.y, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.startX;
    const dy = event.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      setMoving(false);
      setBubble(null);
    }
    d.last = clampSpot({ x: d.originX + dx, y: d.originY + dy }, viewport());
    setSpot(d.last);
  };

  const endDrag = (event) => {
    const d = drag.current;
    drag.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (!d?.moved) return;
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 0);
    setDragging(false);
    setPinned(true);
    savePinnedSpot(d.last);
  };

  const hideForAnHour = () => {
    const until = Date.now() + HIDE_FOR_MS;
    saveHiddenUntil(until);
    setBubble(null);
    setHiddenUntil(until);
  };
  const letRoam = () => {
    clearPinnedSpot();
    setPinned(false);
    setBubble(null);
  };

  const handleBallClick = () => {
    if (justDragged.current) return;
    if (bubble) {
      setBubble(null);
      return;
    }
    // With nothing to say the review row still has to be reachable, so show a bubble with only that row.
    if (!showNext() && latest.current.hasYearReview) setBubble({ key: `review-${Date.now()}`, text: "", tabId: null, action: null });
  };

  const openYearReview = () => {
    setBubble(null);
    yearReview?.onOpen();
  };

  const openTip = () => {
    if (bubble?.action === "theme") onToggleTheme?.();
    else if (bubble?.tabId && onNavigate) onNavigate(bubble.tabId);
    setBubble(null);
  };

  if (config.RONDO?.enabled === false || hidden) return null;

  const onRight = spot.x > window.innerWidth / 2;
  const onTop = spot.y < 210;

  return (
    <div
      className={`rondo${dragging ? " rondo--dragging" : ""}${moving ? " rondo--moving" : ""}${onRight ? " rondo--right" : ""}${onTop ? " rondo--top" : ""}`}
      style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}
    >
      {bubble ? (
        <div className="rondo__bubble" role="status" aria-live="polite" key={bubble.key}>
          <button type="button" className="rondo__close" onClick={() => setBubble(null)} aria-label="Dismiss">
            ×
          </button>
          {!bubble.text ? null : bubble.tabId || bubble.action ? (
            <button type="button" className="rondo__message rondo__message--link" onClick={openTip}>
              {bubble.text} <span aria-hidden="true">→</span>
            </button>
          ) : (
            <p className="rondo__message">{bubble.text}</p>
          )}
          {yearReview ? (
            <button type="button" className={`rondo__review${bubble.text ? "" : " rondo__review--alone"}`} onClick={openYearReview}>
              🎬 Your {yearReview.year} year in review <span aria-hidden="true">→</span>
            </button>
          ) : null}
          {pinned ? (
            <div className="rondo__links">
              <button type="button" className="rondo__hide" onClick={letRoam}>
                {labels.roam}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <span className="rondo__spark rondo__spark--1" aria-hidden="true">✦</span>
      <span className="rondo__spark rondo__spark--2" aria-hidden="true">✦</span>
      <span className="rondo__spark rondo__spark--3" aria-hidden="true">✦</span>
      <span className="rondo__shadow" aria-hidden="true" />
      <button
        type="button"
        className="rondo__ball"
        onClick={handleBallClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={pinned ? letRoam : undefined}
        title={pinned ? `Drag me anywhere. Double-click: ${labels.roam}` : "Drag me anywhere!"}
        aria-label="Rondo, your PUFC buddy. Activate for a suggestion, or drag to move."
      >
        <RondoFace />
      </button>
      <button
        type="button"
        className="rondo__dismiss"
        onClick={hideForAnHour}
        title="Hide Rondo for 1 hour"
        aria-label="Hide Rondo for 1 hour"
      >
        ×
      </button>
    </div>
  );
};
