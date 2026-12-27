import { useEffect, useMemo, useState } from "react";
import { fetchOpenBallonDorSeasons } from "../services/supabase/ballonDor.js";
import { ballonDorTabs, pickBallonDorSeason } from "../utils/ballon-dor.js";

/** How often the tab switches are re-read, so a tab an admin turns on appears without a reload. */
const REFRESH_MS = 60_000;

/**
 * Which Ballon d'Or member tabs this viewer sees right now, and what they are called:
 * { loaded, tabs: { vote: { shown, adminOnly, label }, results: { ... } } }.
 * Reads the latest season that has left draft; a tab set to "admins only" shows only when `isAdmin`.
 * It never throws: with Supabase off, the tables missing or the network down, no tab is shown (this
 * runs on every page, so it must not break the app).
 */
export const useBallonDorTabs = ({ isAdmin = false } = {}) => {
  const [state, setState] = useState({ loaded: false, season: null });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const season = pickBallonDorSeason(await fetchOpenBallonDorSeasons());
        if (!cancelled) setState({ loaded: true, season });
      } catch {
        if (!cancelled) setState((prev) => ({ ...prev, loaded: true }));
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

  const tabs = useMemo(() => ballonDorTabs(state.season, { isAdmin }), [state.season, isAdmin]);
  return { loaded: state.loaded, tabs };
};
