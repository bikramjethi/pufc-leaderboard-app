import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { fetchBallonDorResults, fetchBallonDorResultsPreview, fetchOpenBallonDorSeasons } from "../../services/supabase/ballonDor.js";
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
 *
 * For an admin (`isAdmin`) the page opens on the full table as it stands, whatever the season status and
 * reveal times, with a bar to switch to what members see right now. Nothing here depends on the reveal.
 */
export const BallonDorResults = ({ isAdmin = false }) => {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [state, setState] = useState({ status: "loading", season: null, results: [], error: "" });
  const [fresh, setFresh] = useState(() => new Set());
  const previous = useRef(null);
  // Admins see the whole table by default; this switches to exactly what members see.
  const [memberView, setMemberView] = useState(false);
  const adminFull = isAdmin && !memberView;

  const load = useCallback(async () => {
    try {
      const season = pickBallonDorSeason(await fetchOpenBallonDorSeasons());
      if (!season) return setState({ status: "none", season: null, results: [], error: "" });
      const open = season.status === "revealing" || season.status === "final";
      const publicResults = () => (open ? fetchBallonDorResults(season.season_year) : Promise.resolve([]));
      // If the preview function is not installed yet (rls.sql not re-run), admins still get the public table.
      const results = adminFull ? await fetchBallonDorResultsPreview(season.season_year).catch(publicResults) : await publicResults();
      // Only places that arrive after the first load are animated, so a late joiner is not shown a replay.
      // The admin's full table is not a live reveal, so nothing is animated there.
      setFresh(adminFull ? new Set() : newPlaces(previous.current, results));
      previous.current = results;
      setState({ status: "ready", season, results, error: "" });
    } catch (e) {
      setState((prev) => (prev.status === "ready" ? prev : { status: "error", season: null, results: [], error: e?.message || "Could not load the results." }));
    }
    return undefined;
  }, [adminFull]);

  useEffect(() => {
    previous.current = null;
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
  const adminBar = isAdmin ? (
    <div className="bd-adminbar" role="note">
      <span>
        {adminFull
          ? "🛠 Admin preview: the full table right now, whatever has been revealed. Members only see the places that are revealed."
          : "🛠 This is what members see right now."}
      </span>
      <button type="button" className="btn btn-secondary" onClick={() => setMemberView((value) => !value)}>
        {adminFull ? "See what members see" : "Show the full table"}
      </button>
    </div>
  ) : null;

  if (adminFull) {
    // The layouts treat "final" as a finished table, which is what the full table is.
    const Full = isMobile ? ResultsMobile : ResultsDesktop;
    return (
      <>
        {adminBar}
        <Full season={{ ...season, status: "final" }} title={title} view={view} fresh={fresh} />
      </>
    );
  }
  if (season.status === "voting" || season.status === "closed") {
    return (
      <div className={`bd-res ${isMobile ? "bd-res--mobile" : "bd-res--desktop"}`}>
        {adminBar}
        <ResultsHero season={season} title={title} status={season.status} complete={false} />
      </div>
    );
  }
  const Layout = isMobile ? ResultsMobile : ResultsDesktop;
  return (
    <>
      {adminBar}
      <Layout season={season} title={title} view={view} fresh={fresh} />
    </>
  );
};
