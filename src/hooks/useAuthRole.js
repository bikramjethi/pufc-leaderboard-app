import { useEffect, useState } from "react";
import { isSupabaseConfigured } from "../lib/supabaseClient";
import { getCurrentSession, getMyRole, onAuthSessionChange } from "../services/supabase/auth";

/**
 * The signed-in session and that user's role.
 *
 * status:
 * - "loading": the session or role is still being resolved
 * - "signed-out": no session
 * - "ready": signed in and the role is known (it may be null for users with no role)
 * - "error": signed in but the role could not be read
 *
 * Callers must fail closed: only "ready" with a staff role grants access to admin tools.
 */
export const useAuthRole = () => {
  const [session, setSession] = useState(null);
  const [sessionReady, setSessionReady] = useState(!isSupabaseConfigured);
  const [roleState, setRoleState] = useState({ userId: null, role: null, failed: false });

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let cancelled = false;
    const applySession = (next) => {
      if (cancelled) return;
      setSession(next);
      setSessionReady(true);
    };
    getCurrentSession()
      .then(applySession)
      .catch(() => applySession(null));
    const unsubscribe = onAuthSessionChange(applySession);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    getMyRole()
      .then((role) => {
        if (!cancelled) setRoleState({ userId, role, failed: false });
      })
      .catch(() => {
        if (!cancelled) setRoleState({ userId, role: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  let status;
  if (!sessionReady) status = "loading";
  else if (!userId) status = "signed-out";
  else if (roleState.userId !== userId) status = "loading";
  else status = roleState.failed ? "error" : "ready";

  const role = status === "ready" ? roleState.role : null;
  return { session, role, status };
};
