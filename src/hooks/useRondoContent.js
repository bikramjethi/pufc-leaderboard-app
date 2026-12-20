import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured } from "../lib/supabaseClient";
import { fetchRondoSettings, fetchRondoSuggestions } from "../services/supabase/data";
import {
  DEFAULT_RONDO_GREETING,
  DEFAULT_RONDO_SUGGESTIONS,
  DEFAULT_TIP_GAP_SECONDS,
  parseRondoSettings,
  withThemeTip,
} from "../utils/rondo.js";

/**
 * What Rondo says and how often: { greeting, suggestions, tipGapSeconds }, as staff keep them in
 * Admins Corner. `suggestions` already includes the light/dark mode tip unless staff switched it
 * off. If Supabase is not set up, nothing is saved yet, or a request fails, the built-in hello,
 * tips and gap are used so the buddy always has something to say. An empty tips table means no
 * saved tips on purpose.
 */
export const useRondoContent = () => {
  const [tips, setTips] = useState(DEFAULT_RONDO_SUGGESTIONS);
  const [settings, setSettings] = useState(() => parseRondoSettings(null));

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    fetchRondoSuggestions()
      .then((rows) => {
        if (!cancelled && rows) setTips(rows);
      })
      .catch(() => {}); // keep the built-in tips
    fetchRondoSettings()
      .then((value) => {
        if (!cancelled) setSettings(value);
      })
      .catch(() => {}); // keep the built-in hello, gap and theme tip
    return () => {
      cancelled = true;
    };
  }, []);

  const suggestions = useMemo(() => withThemeTip(tips, settings), [tips, settings]);

  return {
    suggestions,
    greeting: settings.greeting ?? DEFAULT_RONDO_GREETING,
    tipGapSeconds: settings.tipGapSeconds ?? DEFAULT_TIP_GAP_SECONDS,
  };
};
