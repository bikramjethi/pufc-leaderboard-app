import { useCallback, useEffect, useRef, useState } from "react";
import {
  DONE_STATE,
  TOUR_STEPS,
  availableSteps,
  parseTourState,
  shouldAutoStart,
  snoozedState,
  tourStorageKey,
} from "../utils/tour.js";

const START_DELAY_MS = 1500; // let the page settle after login before the tour appears
const RETRY_MS = 500; // how often to look again while the entry screen or a modal is in the way

const readState = (userId) => {
  try {
    return parseTourState(window.localStorage.getItem(tourStorageKey(userId)));
  } catch {
    return parseTourState(null);
  }
};
const writeState = (userId, state) => {
  try {
    window.localStorage.setItem(tourStorageKey(userId), JSON.stringify(state));
  } catch {
    // storage unavailable: the tour may show again next visit
  }
};

/**
 * The member tour. It starts by itself once for a signed-in member (never after it was finished,
 * and not for five days after "Skip tour"), waiting until nothing else is on screen (`blocked`, or
 * the entry screen). Progress is kept in localStorage per login, so it is per browser, not per account.
 *
 * Returns { active, step, index, total, next, skipTour, start }. `next` is also what "Skip" does:
 * move on to the following step; past the last step the tour is finished for good.
 */
export const useTour = ({ userId, ready, blocked, isTabAvailable }) => {
  const [steps, setSteps] = useState([]);
  const [index, setIndex] = useState(0);
  const active = steps.length > 0;
  const triedAutoStart = useRef(null); // the login the automatic start was already decided for

  const latest = useRef({});
  useEffect(() => {
    latest.current = { isTabAvailable };
  });

  const start = useCallback(() => {
    const list = availableSteps(TOUR_STEPS, latest.current.isTabAvailable ?? (() => true));
    if (list.length === 0) return;
    setSteps(list);
    setIndex(0);
  }, []);

  useEffect(() => {
    if (!ready || !userId || active || triedAutoStart.current === userId) return undefined;
    let timer;
    const attempt = () => {
      // The entry screen and any open dialog come first; look again shortly.
      if (blocked || document.querySelector(".entry")) {
        timer = setTimeout(attempt, RETRY_MS);
        return;
      }
      triedAutoStart.current = userId;
      if (shouldAutoStart(readState(userId), Date.now())) start();
    };
    timer = setTimeout(attempt, START_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, userId, active, blocked, start]);

  const close = useCallback(
    (state) => {
      writeState(userId, state);
      setSteps([]);
      setIndex(0);
    },
    [userId]
  );

  const next = useCallback(() => {
    if (index + 1 >= steps.length) close(DONE_STATE);
    else setIndex(index + 1);
  }, [index, steps.length, close]);

  const skipTour = useCallback(() => close(snoozedState(Date.now())), [close]);

  return { active, step: steps[index] ?? null, index, total: steps.length, next, skipTour, start };
};
