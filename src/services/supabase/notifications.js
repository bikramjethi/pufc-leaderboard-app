import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

// The database is not updated yet (run supabase/schema.sql and rls.sql): the bell just stays empty.
const NOT_SET_UP = new Set(["PGRST205", "PGRST202", "PGRST200"]);

const FEED_COLUMNS =
  "id,kind,thread_id,message_id,event_count,created_at,read_at,thread:feed_threads(title),actor:players!notifications_actor_player_id_fkey(player_name)";
// Lineup notifications point at a match. Until schema.sql has been re-run the column does not exist,
// so the request falls back to the feed columns only.
const COLUMNS =
  "id,kind,thread_id,message_id,match_id,event_count,created_at,read_at,thread:feed_threads(title),match:weekly_tracker_matches(date),actor:players!notifications_actor_player_id_fkey(player_name)";
const COLUMN_MISSING = new Set(["42703", "PGRST200", "PGRST204"]);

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
  const load = (columns) => db.from("notifications").select(columns).order("created_at", { ascending: false }).limit(limit);
  const unreadQuery = db.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  const [first, unread] = await Promise.all([load(COLUMNS), unreadQuery]);
  const list = COLUMN_MISSING.has(first.error?.code) ? await load(FEED_COLUMNS) : first;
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
