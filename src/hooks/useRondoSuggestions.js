import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "../lib/supabaseClient";
import { fetchRondoSuggestions } from "../services/supabase/data";
import { DEFAULT_RONDO_SUGGESTIONS } from "../utils/rondo.js";

/**
 * Rondo's tips: the ones staff keep in the database. If Supabase is not set up, the table does not
 * exist yet, or the request fails, the built-in tips are used so the buddy still has things to say.
 * An empty table means no tips on purpose, so Rondo only says hello.
 */
export const useRondoSuggestions = () => {
  const [suggestions, setSuggestions] = useState(DEFAULT_RONDO_SUGGESTIONS);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    fetchRondoSuggestions()
      .then((rows) => {
        if (!cancelled && rows) setSuggestions(rows);
      })
      .catch(() => {}); // keep the built-in tips
    return () => {
      cancelled = true;
    };
  }, []);

  return suggestions;
};
