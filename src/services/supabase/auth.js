import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

export const getCurrentSession = async () => {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data?.session ?? null;
};

export const signInWithPassword = async ({ email, password }) => {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error("Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
};

export const signOut = async () => {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
};

/** The signed-in user's own role ("admin", "editor", ...), or null when they have none. */
export const getMyRole = async () => {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc("get_my_role");
  if (error) throw error;
  return data ?? null;
};

/**
 * The player name of the signed-in member, read from their own player_accounts row (allowed by
 * the "members read own account" policy). Looked up live so a renamed player is greeted by the
 * new name. Returns null for accounts with no member row, such as staff.
 */
export const getMyPlayerName = async (userId) => {
  if (!isSupabaseConfigured || !supabase || !userId) return null;
  const { data, error } = await supabase
    .from("player_accounts")
    .select("players(player_name)")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.players?.player_name ?? null;
};

/** The signed-in member's own player id and name, or null when the login has no member row. */
export const getMyPlayer = async (userId) => {
  if (!isSupabaseConfigured || !supabase || !userId) return null;
  const { data, error } = await supabase
    .from("player_accounts")
    .select("player_id,players(player_name)")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { playerId: data.player_id, playerName: data.players?.player_name ?? null };
};

/** Calls back with the current session on sign-in, sign-out and token refresh. Returns an unsubscribe. */
export const onAuthSessionChange = (callback) => {
  if (!isSupabaseConfigured || !supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session ?? null);
  });
  return () => data.subscription.unsubscribe();
};

