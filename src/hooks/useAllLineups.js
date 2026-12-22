import { useEffect, useState } from "react";
import { fetchAllLineups, lineupsConfigured } from "../services/supabase/lineups.js";

/**
 * Every saved lineup, by match id: { [matchId]: { matchId, payload, updatedAt, editorName } }.
 * Loaded once when `enabled` turns on. Empty while loading, without Supabase, or when the lineup
 * tables are not set up yet (the pages then simply show no provisional lineups).
 */
export const useAllLineups = (enabled = true) => {
  const [byMatch, setByMatch] = useState({});

  useEffect(() => {
    if (!enabled || !lineupsConfigured) return undefined;
    let cancelled = false;
    fetchAllLineups()
      .then((rows) => {
        if (!cancelled) setByMatch(Object.fromEntries(rows.map((row) => [row.matchId, row])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return byMatch;
};
