import { useCallback, useEffect, useState } from "react";
import { fetchYearlyAwards } from "../services/supabase/yearlyAwards.js";

/** Loads a season's awards and keeps them fresh for the Setup and Monitoring sub-tabs. */
export const useYearlyAwardList = (year) => {
  const [awards, setAwards] = useState([]);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    // No season picked yet (still loading, or none exist): there is nothing to fetch, and a null year would be sent as the text "null".
    if (year == null) {
      setAwards([]);
      setError("");
      return;
    }
    try {
      setAwards(await fetchYearlyAwards(year));
      setError("");
    } catch (e) {
      setError(e?.message || "Could not load the awards.");
    }
  }, [year]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { awards, error, reload };
};
