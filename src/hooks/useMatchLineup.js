import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearLineup, fetchLineups, fetchUpcomingMatches, lineupsConfigured, saveLineup } from "../services/supabase/lineups.js";
import { addDays, isLineupLocked, localDateIso, pickDefaultMatchId } from "../utils/lineup.js";

// Matches stay in the list for as long as the daily clean-up keeps their lineup, so a match that has
// been played but not entered yet can still be opened (and fixed by an admin).
const LOOKBACK_DAYS = 14;

/**
 * The saved lineup of the upcoming matches for Create Lineup: which matches are coming up, which one
 * is open (the next one by default), its saved lineup, and saving/clearing it.
 *
 * `memberName` is the signed-in member (null for visitors) and `isStaff` an admin/editor session. The
 * database enforces who may save; `canSave` only decides what the page offers.
 * `lineup` is { matchId, payload, updatedAt, editorName } or null; `status` is "loading", "ready" or "error".
 */
export const useMatchLineup = ({ memberName = null, isStaff = false, initialMatchId = null }) => {
  const initialMatch = useRef(initialMatchId); // read once: where to open (e.g. from a notification)
  const [status, setStatus] = useState(lineupsConfigured ? "loading" : "off");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState([]);
  const [lineups, setLineups] = useState({}); // match id -> lineup
  const [matchId, setMatchId] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (!lineupsConfigured) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const upcoming = await fetchUpcomingMatches(addDays(localDateIso(), -LOOKBACK_DAYS));
        const saved = await fetchLineups(upcoming.map((match) => match.id));
        if (cancelled) return;
        setMatches(upcoming);
        setLineups(Object.fromEntries(saved.map((lineup) => [lineup.matchId, lineup])));
        setMatchId(upcoming.some((match) => match.id === initialMatch.current) ? initialMatch.current : pickDefaultMatchId(upcoming));
        setStatus("ready");
      } catch (e) {
        if (cancelled) return;
        setError(e?.message || "Could not load the upcoming matches.");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectMatch = useCallback(async (id) => {
    setMatchId(id);
    setNotice("");
    setActionError("");
    try {
      // Someone may have saved a newer lineup since the page loaded.
      const [fresh] = await fetchLineups([id]);
      setLineups((prev) => {
        const next = { ...prev };
        if (fresh) next[id] = fresh;
        else delete next[id];
        return next;
      });
    } catch {
      // keep what is already on the page
    }
  }, []);

  const match = useMemo(() => matches.find((item) => item.id === matchId) ?? null, [matches, matchId]);
  const locked = isLineupLocked({ matchDate: match?.matchDate, isStaff });
  const canSave = Boolean(match) && (Boolean(memberName) || isStaff) && !locked;

  const save = useCallback(
    async (payload) => {
      if (!match) return false;
      setSaving(true);
      setNotice("");
      setActionError("");
      try {
        const updatedAt = await saveLineup(match.id, payload);
        setLineups((prev) => ({ ...prev, [match.id]: { matchId: match.id, payload, updatedAt, editorName: memberName } }));
        setNotice("Saved ✓");
        return true;
      } catch (e) {
        setActionError(e?.message || "Could not save the lineup.");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [match, memberName]
  );

  const clear = useCallback(async () => {
    if (!match) return false;
    setSaving(true);
    setNotice("");
    setActionError("");
    try {
      await clearLineup(match.id);
      setLineups((prev) => {
        const next = { ...prev };
        delete next[match.id];
        return next;
      });
      setNotice("Saved lineup removed.");
      return true;
    } catch (e) {
      setActionError(e?.message || "Could not remove the lineup.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [match]);

  return {
    status,
    error,
    matches,
    lineups,
    matchId,
    match,
    lineup: lineups[matchId] ?? null,
    locked,
    canSave,
    saving,
    notice,
    actionError,
    selectMatch,
    save,
    clear,
  };
};
