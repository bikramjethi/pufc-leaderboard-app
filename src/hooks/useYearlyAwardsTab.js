import { useEffect, useMemo, useState } from "react";
import { fetchOpenYearlyAwardSeasons } from "../services/supabase/yearlyAwards.js";
import { yearlyAwardsTab } from "../utils/yearly-awards.js";

/** How often the tab switch is re-read, so a tab an admin turns on appears without a reload. */
const REFRESH_MS = 60_000;

/**
 * Whether this viewer sees the Yearly Awards tab right now, and what it is called:
 * { loaded, tab: { shown, adminOnly, label } }. It never throws: with Supabase off, the tables missing
 * or the network down, the tab is simply not shown (this runs on every page, so it must not break the app).
 */
export const useYearlyAwardsTab = ({ isAdmin = false } = {}) => {
  const [state, setState] = useState({ loaded: false, seasons: [] });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const seasons = await fetchOpenYearlyAwardSeasons();
        if (!cancelled) setState({ loaded: true, seasons });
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

  const tab = useMemo(() => yearlyAwardsTab(state.seasons, { isAdmin }), [state.seasons, isAdmin]);
  return { loaded: state.loaded, tab };
};
