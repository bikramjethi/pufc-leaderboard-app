import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

// The database is not updated yet (run supabase/schema.sql and rls.sql): the bell just stays empty.
const NOT_SET_UP = new Set(["PGRST205", "PGRST202", "PGRST200"]);

const COLUMNS =
  "id,kind,thread_id,message_id,event_count,created_at,read_at,thread:feed_threads(title),actor:players!notifications_actor_player_id_fkey(player_name)";

const client = () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("Notifications need Supabase to be set up.");
  return supabase;
};

/**
 * The signed-in member's latest notifications (newest first) and how many are unread. The database
 * only returns the caller's own rows. Returns { items: [], unreadCount: 0 } until the tables exist.
 */
export const fetchNotifications = async (limit = 30) => {
  const db = client();
  const [list, unread] = await Promise.all([
    db.from("notifications").select(COLUMNS).order("created_at", { ascending: false }).limit(limit),
    db.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  const error = list.error || unread.error;
  if (error) {
    if (NOT_SET_UP.has(error.code)) return { items: [], unreadCount: 0 };
    throw new Error(error.message || "Could not load notifications.");
  }
  return { items: list.data ?? [], unreadCount: unread.count ?? 0 };
};

export const markNotificationRead = async (id) => {
  const { error } = await client().rpc("mark_notification_read", { p_id: id });
  if (error) throw new Error(error.message || "Could not mark that as read.");
};

export const markAllNotificationsRead = async () => {
  const { error } = await client().rpc("mark_all_notifications_read");
  if (error) throw new Error(error.message || "Could not mark them as read.");
};
