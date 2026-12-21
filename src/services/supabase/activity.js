import { supabase, isSupabaseConfigured } from "../../lib/supabaseClient";

/**
 * Tells the database a signed-in member is using the app (see record_member_visit() in rls.sql).
 * Only call this for a signed-in member: guests are never tracked, and the database refuses them
 * anyway. Failures are ignored on purpose; tracking must never get in the member's way.
 */
export const recordMemberVisit = async () => {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    await supabase.rpc("record_member_visit");
  } catch {
    // ignore: a missed ping just means one visit is not counted
  }
};

/** Admin only: visits and active days per member with a login (see admin_member_activity() in rls.sql). */
export const fetchMemberActivity = async () => {
  if (!isSupabaseConfigured || !supabase) throw new Error("Visit tracking needs Supabase to be set up.");
  const { data, error } = await supabase.rpc("admin_member_activity");
  if (error) {
    if (error.code === "PGRST202") throw new Error("Visit tracking is not in the database yet. Run supabase/schema.sql and then supabase/rls.sql.");
    throw error;
  }
  return data || [];
};
