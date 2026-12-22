import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "../lib/supabaseClient";
import { fetchPersonalization } from "../services/supabase/personalization";
import { DEFAULT_PERSONALIZATION } from "../utils/personalization.js";

/**
 * The personalization settings staff keep in Admins Corner. Starts with the defaults (Year in Review
 * on, 2026) and keeps them if nothing is saved or the request fails, so a visitor never waits on it.
 */
export const usePersonalization = () => {
  const [settings, setSettings] = useState(DEFAULT_PERSONALIZATION);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    fetchPersonalization()
      .then((value) => {
        if (!cancelled) setSettings(value);
      })
      .catch(() => {}); // keep the defaults
    return () => {
      cancelled = true;
    };
  }, []);

  return settings;
};
