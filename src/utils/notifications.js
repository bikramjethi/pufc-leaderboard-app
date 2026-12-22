import { matchDateToIso, matchLabel } from "./lineup.js";

/** Wording for the notification bell. Rows come from the notifications table (see services/supabase/notifications.js). */

/** "X tagged you in "Title"", "X posted the lineup for Sat 26 Dec 2026", "3 new replies in "Title"", "2 people reacted to your message in "Title"". */
export const describeNotification = (notification) => {
  const who = notification?.actor?.player_name || "PUFC admin";
  const title = notification?.thread?.title ? `"${notification.thread.title}"` : "a thread";
  const count = Math.max(1, Number(notification?.event_count) || 1);
  switch (notification?.kind) {
    case "mention":
      return `${who} tagged you in ${title}`;
    case "reply":
      return count > 1 ? `${count} new replies in ${title}` : `${who} replied in ${title}`;
    case "reaction":
      return count > 1 ? `${count} people reacted to your message in ${title}` : `${who} reacted to your message in ${title}`;
    case "lineup": {
      const date = matchLabel({ matchDate: matchDateToIso(notification?.match?.date) });
      return `${who} posted the lineup for ${date || "the next match"}`;
    }
    default:
      return `New activity in ${title}`;
  }
};

/** The icon that goes with each kind. */
export const notificationIcon = (kind) => ({ mention: "🏷️", reply: "💬", reaction: "🔥", lineup: "📋" })[kind] ?? "🔔";

/** The number shown on the bell: exact up to 9, then "9+". "" when there is nothing unread. */
export const badgeLabel = (unreadCount) => {
  const count = Math.max(0, Number(unreadCount) || 0);
  if (count === 0) return "";
  return count > 9 ? "9+" : String(count);
};
