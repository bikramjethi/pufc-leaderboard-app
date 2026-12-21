import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured } from "../lib/supabaseClient";
import { fetchRondoSettings, fetchRondoSuggestions } from "../services/supabase/data";
import {
  DEFAULT_RONDO_GREETING,
  DEFAULT_RONDO_SUGGESTIONS,
  RONDO_TIMING_SETTINGS,
  resolveLabels,
  withThemeTip,
} from "../utils/rondo.js";
import { parseAllRondoSettings } from "../utils/rondo-context.js";

/** How long to wait for the saved settings before using the built-in ones, so a slow request cannot keep Rondo away. */
const SETTINGS_WAIT_MS = 4000;

/**
 * What Rondo says and how it behaves, as staff keep it in Admins Corner:
 * { ready, greeting, suggestions, labels, smartTips, firstDelaySeconds, tipGapSeconds, bubbleSeconds }.
 * `suggestions` already includes the light/dark mode tip unless staff switched it off. If Supabase
 * is not set up, nothing is saved yet, or a request fails, the built-in values are used so the buddy
 * always has something to say. `ready` turns true once the saved settings have loaded (or failed,
 * or waited too long); Rondo holds its first hello until then so a saved delay actually applies.
 */
export const useRondoContent = () => {
  const [tips, setTips] = useState(DEFAULT_RONDO_SUGGESTIONS);
  const [settings, setSettings] = useState(() => parseAllRondoSettings(null));
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    const finish = () => {
      if (!cancelled) setReady(true);
    };
    const giveUp = setTimeout(finish, SETTINGS_WAIT_MS);
    fetchRondoSuggestions()
      .then((rows) => {
        if (!cancelled && rows) setTips(rows);
      })
      .catch(() => {}); // keep the built-in tips
    fetchRondoSettings()
      .then((value) => {
        if (!cancelled) setSettings(value);
      })
      .catch(() => {}) // keep the built-in values
      .finally(finish);
    return () => {
      cancelled = true;
      clearTimeout(giveUp);
    };
  }, []);

  const suggestions = useMemo(() => withThemeTip(tips, settings), [tips, settings]);
  const labels = useMemo(() => resolveLabels(settings.labels), [settings.labels]);
  const timing = (key) => settings[key] ?? RONDO_TIMING_SETTINGS[key].fallback;

  return {
    ready,
    suggestions,
    labels,
    smartTips: settings.smartTips,
    greeting: settings.greeting ?? DEFAULT_RONDO_GREETING,
    firstDelaySeconds: timing("firstDelaySeconds"),
    tipGapSeconds: timing("tipGapSeconds"),
    bubbleSeconds: timing("bubbleSeconds"),
  };
};
