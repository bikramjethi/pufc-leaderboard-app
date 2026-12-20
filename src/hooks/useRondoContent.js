import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "../lib/supabaseClient";
import { fetchRondoGreeting, fetchRondoSuggestions } from "../services/supabase/data";
import { DEFAULT_RONDO_GREETING, DEFAULT_RONDO_SUGGESTIONS } from "../utils/rondo.js";

/**
 * What Rondo says: { greeting, suggestions }, as staff keep them in Admins Corner. If Supabase is
 * not set up, nothing is saved yet, or a request fails, the built-in hello and tips are used so
 * the buddy always has something to say. An empty tips table means no tips on purpose, so Rondo
 * only says hello.
 */
export const useRondoContent = () => {
  const [suggestions, setSuggestions] = useState(DEFAULT_RONDO_SUGGESTIONS);
  const [greeting, setGreeting] = useState(DEFAULT_RONDO_GREETING);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    fetchRondoSuggestions()
      .then((rows) => {
        if (!cancelled && rows) setSuggestions(rows);
      })
      .catch(() => {}); // keep the built-in tips
    fetchRondoGreeting()
      .then((text) => {
        if (!cancelled && text) setGreeting(text);
      })
      .catch(() => {}); // keep the built-in hello
    return () => {
      cancelled = true;
    };
  }, []);

  return { suggestions, greeting };
};
