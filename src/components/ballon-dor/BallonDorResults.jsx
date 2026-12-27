import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { fetchBallonDorResults, fetchOpenBallonDorSeasons } from "../../services/supabase/ballonDor.js";
import { newPlaces, pickBallonDorSeason, resultsView } from "../../utils/ballon-dor.js";
import { ResultsDesktop } from "./ResultsDesktop.jsx";
import { ResultsHero } from "./results-parts.jsx";
import { ResultsMobile } from "./ResultsMobile.jsx";
import "./BallonDorVote.css";
import "./BallonDorResults.css";

const MOBILE_QUERY = "(max-width: 768px)";
/** How often the page asks for newly revealed places while the ceremony may be running. */
const POLL_MS = 6000;

/**
 * Public (guests too). The Ballon d'Or results of the latest season that has left draft. The database only
 * ever returns the places already revealed, so what this page shows is exactly what has been announced: it
 * polls every few seconds and animates each new place in. Separate layouts for phones and wider screens.
 */
export const BallonDorResults = () => {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [state, setState] = useState({ status: "loading", season: null, results: [], error: "" });
  const [fresh, setFresh] = useState(() => new Set());
  const previous = useRef(null);

  const load = useCallback(async () => {
    try {
      const season = pickBallonDorSeason(await fetchOpenBallonDorSeasons());
      if (!season) return setState({ status: "none", season: null, results: [], error: "" });
      const open = season.status === "revealing" || season.status === "final";
      const results = open ? await fetchBallonDorResults(season.season_year) : [];
      // Only places that arrive after the first load are animated, so a late joiner is not shown a replay.
      setFresh(newPlaces(previous.current, results));
      previous.current = results;
      setState({ status: "ready", season, results, error: "" });
    } catch (e) {
      setState((prev) => (prev.status === "ready" ? prev : { status: "error", season: null, results: [], error: e?.message || "Could not load the results." }));
    }
    return undefined;
  }, []);

  useEffect(() => {
    load();
    const onTick = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = setInterval(onTick, POLL_MS);
    document.addEventListener("visibilitychange", onTick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onTick);
    };
  }, [load]);

  const { season, results } = state;
  const view = useMemo(() => (season ? resultsView(results, season.places_to_publish) : null), [season, results]);

  if (state.status === "loading") return <p className="fifa__muted">Loading...</p>;
  if (state.status === "error") return <p className="error-message">{state.error}</p>;
  if (state.status === "none") return <p className="fifa__muted">The Ballon d'Or results are not available yet.</p>;

  const title = season.title || `Ballon d'Or ${season.season_year}`;
  if (season.status === "voting" || season.status === "closed") {
    return (
      <div className={`bd-res ${isMobile ? "bd-res--mobile" : "bd-res--desktop"}`}>
        <ResultsHero season={season} title={title} status={season.status} complete={false} />
      </div>
    );
  }
  const Layout = isMobile ? ResultsMobile : ResultsDesktop;
  return <Layout season={season} title={title} view={view} fresh={fresh} />;
};
