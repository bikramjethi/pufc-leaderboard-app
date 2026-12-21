import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

const TABLE_MISSING = "PGRST205";
const FUNCTION_MISSING = "PGRST202";

const client = () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("The feed needs Supabase to be set up.");
  return supabase;
};

/** Turns a database error into text for the page: setup problems get a clear hint, rule messages pass through. */
const explain = (error) => {
  if (error?.code === TABLE_MISSING || error?.code === FUNCTION_MISSING) {
    return new Error("The feed is not in the database yet. Run supabase/schema.sql and then supabase/rls.sql.");
  }
  return new Error(error?.message || "Something went wrong with the feed.");
};

const check = ({ data, error }) => {
  if (error) throw explain(error);
  return data;
};

// The "!..._fkey" hints choose the author link. Without them PostgREST also sees players reachable
// through the feed_pins / feed_reactions join tables and refuses to guess ("more than one relationship").
const THREAD_COLUMNS =
  "id,title,pinned,locked,hidden,created_at,last_activity_at,author_player_id,author_user_id,author:players!feed_threads_author_player_id_fkey(player_name,member_profiles(photo_path,photo_updated_at)),feed_messages(count)";

/** Latest threads (admin-pinned first, then by recent activity). Hidden ones only come back for staff. */
export const fetchThreads = async (limit = 60) =>
  check(
    await client()
      .from("feed_threads")
      .select(THREAD_COLUMNS)
      .order("pinned", { ascending: false })
      .order("last_activity_at", { ascending: false })
      .limit(limit)
  ).map(({ feed_messages: counts, ...thread }) => ({ ...thread, messageCount: counts?.[0]?.count ?? 0 }));

const MESSAGE_COLUMNS =
  "id,thread_id,body,hidden,created_at,edited_at,author_player_id,author_user_id,author:players!feed_messages_author_player_id_fkey(player_name,member_profiles(photo_path,photo_updated_at)),feed_reactions(emoji,player_id)";

/**
 * The messages of many threads in one request, oldest first, with who reacted how. One request for
 * the whole list lets every thread show expanded without a request per thread. If more than `limit`
 * exist, the newest `limit` are kept. Returns [] for an empty list of ids.
 */
export const fetchMessagesForThreads = async (threadIds, limit = 1000) =>
  threadIds.length === 0
    ? []
    : check(
        await client()
          .from("feed_messages")
          .select(MESSAGE_COLUMNS)
          .in("thread_id", threadIds)
          .order("created_at", { ascending: false })
          .limit(limit)
      ).reverse();

/** Creates the thread and its opening message together. Returns the new thread id. */
export const startThread = async ({ title, body }) =>
  check(await client().rpc("feed_start_thread", { p_title: title, p_body: body }));

export const postMessage = async (threadId, body) =>
  check(await client().from("feed_messages").insert({ thread_id: threadId, body: String(body).trim() }).select("id").single());

export const editMessage = async (messageId, body) =>
  check(await client().from("feed_messages").update({ body: String(body).trim() }).eq("id", messageId).select("id").single());

export const deleteMessage = async (messageId) => check(await client().from("feed_messages").delete().eq("id", messageId));

export const deleteThread = async (threadId) => check(await client().from("feed_threads").delete().eq("id", threadId));

/** Staff only: change pinned, locked or hidden on a thread (the database rejects anyone else). */
export const setThreadFlags = async (threadId, flags) =>
  check(await client().from("feed_threads").update(flags).eq("id", threadId).select("id").single());

/** Staff only: hide or show a message. */
export const setMessageHidden = async (messageId, hidden) =>
  check(await client().from("feed_messages").update({ hidden }).eq("id", messageId).select("id").single());

/** Adds the reaction, or removes it when the member already used it on that message. */
export const toggleReaction = async ({ messageId, playerId, emoji, active }) => {
  const feed = client();
  if (active) {
    return check(
      await feed.from("feed_reactions").delete().eq("message_id", messageId).eq("player_id", playerId).eq("emoji", emoji)
    );
  }
  return check(await feed.from("feed_reactions").insert({ message_id: messageId, player_id: playerId, emoji }));
};

/** The thread ids the signed-in member has pinned for themselves. */
export const fetchMyPins = async (playerId) =>
  new Set(check(await client().from("feed_pins").select("thread_id").eq("player_id", playerId)).map((row) => row.thread_id));

export const pinThread = async (playerId, threadId) =>
  check(await client().from("feed_pins").insert({ player_id: playerId, thread_id: threadId }));

export const unpinThread = async (playerId, threadId) =>
  check(await client().from("feed_pins").delete().eq("player_id", playerId).eq("thread_id", threadId));
