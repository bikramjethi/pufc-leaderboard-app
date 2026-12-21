import { useEffect } from "react";
import { recordMemberVisit } from "../services/supabase/activity.js";

// A light heartbeat keeps the member's "last seen" fresh while they use the app. The database starts a
// new visit only after 30 minutes without a ping, so this never inflates the visit count.
const HEARTBEAT_MS = 5 * 60 * 1000;

/**
 * Counts a signed-in member's visits: one ping when the app opens, one every 5 minutes while the tab
 * is visible, and one when a hidden tab comes back to the front. Does nothing for guests
 * (`isMember` false), so visitors who are not logged in are never recorded.
 */
export const useVisitTracking = (userId, isMember) => {
  useEffect(() => {
    if (!userId || !isMember) return undefined;
    let lastPing = 0;
    const ping = () => {
      if (document.hidden || Date.now() - lastPing < HEARTBEAT_MS) return;
      lastPing = Date.now();
      recordMemberVisit();
    };
    ping();
    const timer = setInterval(ping, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [userId, isMember]);
};
