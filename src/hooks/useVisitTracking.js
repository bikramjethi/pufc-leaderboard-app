import { useEffect } from "react";
import { recordMemberVisit } from "../services/supabase/activity.js";

// The database starts a new visit after 30 minutes of quiet, so asking more often is pointless.
const PING_AFTER_MS = 30 * 60 * 1000;

/**
 * Counts a signed-in member's visits: one ping when the app opens in a visible tab, and another when
 * a tab that stayed open comes back to the front after 30 minutes. Does nothing for guests
 * (`isMember` false), so visitors who are not logged in are never recorded.
 */
export const useVisitTracking = (userId, isMember) => {
  useEffect(() => {
    if (!userId || !isMember) return undefined;
    let lastPing = 0;
    const ping = () => {
      if (document.hidden || Date.now() - lastPing < PING_AFTER_MS) return;
      lastPing = Date.now();
      recordMemberVisit();
    };
    ping();
    document.addEventListener("visibilitychange", ping);
    return () => document.removeEventListener("visibilitychange", ping);
  }, [userId, isMember]);
};
