import { useEffect, useMemo, useState } from "react";
import { loadSeasonMatches } from "../services/year-review.js";
import { analyzeSeason, buildYearReview, isReviewActive } from "../utils/year-review/index.js";

/**
 * The signed-in member's Year in Review. Nothing is loaded unless the review is switched on, still
 * inside its window, and the visitor is a member. Returns { active, status, review } where status is
 * "idle" | "loading" | "ready" | "error" and review is { hasData, slides, ... } once ready (else null).
 */
export const useYearReview = ({ enabled, year, memberName }) => {
  const active = Boolean(memberName) && isReviewActive({ enabled, year });
  const [loaded, setLoaded] = useState({ year: null, status: "idle", analysis: null });

  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    setLoaded({ year, status: "loading", analysis: null });
    loadSeasonMatches(year)
      .then((matches) => {
        if (!cancelled) setLoaded({ year, status: "ready", analysis: analyzeSeason({ matches, year }) });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ year, status: "error", analysis: null });
      });
    return () => {
      cancelled = true;
    };
  }, [active, year]);

  const current = active && loaded.year === year;
  const review = useMemo(
    () => (current && loaded.analysis ? buildYearReview({ analysis: loaded.analysis, memberName }) : null),
    [current, loaded.analysis, memberName]
  );

  return { active, status: current ? loaded.status : "idle", review };
};
