import { useEffect, useState } from "react";
import { fetchOpenBallonDorSeasons } from "../services/supabase/ballonDor.js";
import { ballonDorTabs, pickBallonDorSeason } from "../utils/ballon-dor.js";

/** How often the tab switches are re-read, so a tab an admin turns on appears without a reload. */
const REFRESH_MS = 60_000;

const NO_TABS = ballonDorTabs(null);

/**
 * Which Ballon d'Or member tabs are on right now, and what they are called:
 * { loaded, tabs: { vote: { shown, label }, results: { shown, label } } }.
 * Reads the latest season that has left draft. It never throws: with Supabase off, the tables missing
 * or the network down, no tab is shown (this runs on every page, so it must not break the app).
 */
export const useBallonDorTabs = () => {
  const [state, setState] = useState({ loaded: false, tabs: NO_TABS });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const season = pickBallonDorSeason(await fetchOpenBallonDorSeasons());
        if (!cancelled) setState({ loaded: true, tabs: ballonDorTabs(season) });
      } catch {
        if (!cancelled) setState((prev) => ({ loaded: true, tabs: prev.tabs }));
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    const timer = setInterval(onVisible, REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return state;
};
