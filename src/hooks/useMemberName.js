import { useEffect, useState } from "react";
import { getMyPlayerName } from "../services/supabase/auth";

/**
 * The signed-in member's player name, or null (signed out, a staff account with no member row,
 * or the lookup failed). If the lookup fails, the name stored in the login's metadata when it
 * was created is used so the greeting still works.
 */
export const useMemberName = (session) => {
  const userId = session?.user?.id ?? null;
  const metadataName = session?.user?.user_metadata?.player_name ?? null;
  const [lookup, setLookup] = useState({ userId: null, name: null });

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    getMyPlayerName(userId)
      .then((name) => {
        if (!cancelled) setLookup({ userId, name });
      })
      .catch(() => {
        if (!cancelled) setLookup({ userId, name: metadataName });
      });
    return () => {
      cancelled = true;
    };
  }, [userId, metadataName]);

  return userId && lookup.userId === userId ? lookup.name : null;
};
