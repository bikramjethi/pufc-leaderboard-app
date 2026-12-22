import { useCallback, useEffect, useRef, useState } from "react";
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from "../services/supabase/notifications";

const POLL_MS = 2 * 60 * 1000;

/**
 * The signed-in member's notifications. Loads when `enabled` turns on (login), then again when the
 * tab regains focus and every 2 minutes while the page is visible (polling, not realtime).
 * Marking as read updates the screen at once and then tells the database; if that fails the list is
 * reloaded so the screen never drifts from the truth.
 */
export const useNotifications = (enabled) => {
  const [state, setState] = useState({ items: [], unreadCount: 0 });
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const next = await fetchNotifications();
      if (ticket === latest.current) setState(next);
    } catch {
      // keep what is on screen; the next refresh tries again
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      latest.current += 1; // ignore anything still in flight
      setState({ items: [], unreadCount: 0 });
      return undefined;
    }
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, refresh]);

  const markRead = useCallback(
    async (id) => {
      setState((current) => {
        const target = current.items.find((item) => item.id === id);
        if (!target || target.read_at) return current;
        return {
          items: current.items.map((item) => (item.id === id ? { ...item, read_at: new Date().toISOString() } : item)),
          unreadCount: Math.max(0, current.unreadCount - 1),
        };
      });
      try {
        await markNotificationRead(id);
      } catch {
        refresh();
      }
    },
    [refresh]
  );

  const markAllRead = useCallback(async () => {
    const stamp = new Date().toISOString();
    setState((current) => ({
      items: current.items.map((item) => (item.read_at ? item : { ...item, read_at: stamp })),
      unreadCount: 0,
    }));
    try {
      await markAllNotificationsRead();
    } catch {
      refresh();
    }
  }, [refresh]);

  return { ...state, refresh, markRead, markAllRead };
};
