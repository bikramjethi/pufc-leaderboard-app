import { useEffect, useRef, useState } from "react";
import { getMyPlayer } from "../services/supabase/auth";
import { fetchMyMemberProfile, fetchMyPrivateDetails } from "../services/supabase/data";
import { profileFilledCount, rowToProfile } from "../utils/member-profile.js";

/** How long to wait for these lookups before Rondo carries on without them. */
const FACTS_WAIT_MS = 4000;

/**
 * What Rondo needs to know about the signed-in member: { ready, dateOfBirth, profileFilled }.
 * Both come from the member's own rows (the database only lets them read their own date of birth),
 * so a visitor or a staff account without a player gets nothing. `profileFilled` is how many profile
 * questions they have answered (null when unknown), and is looked up again when they change page so
 * the nudge goes away once they have filled it in. `ready` is true once the first lookup finished, or
 * failed, or took too long, so Rondo can hold its first hello until a birthday could be checked.
 */
export const useRondoMemberFacts = ({ userId, activeTab }) => {
  const [facts, setFacts] = useState({ userId: null, playerId: null, dateOfBirth: null, profileFilled: null });
  const [doneFor, setDoneFor] = useState(null); // the user id the first lookup finished for
  const tabRef = useRef(activeTab);
  const fetchedTab = useRef(null);

  useEffect(() => {
    tabRef.current = activeTab;
  });

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    const finish = () => {
      if (!cancelled) setDoneFor(userId);
    };
    const giveUp = setTimeout(finish, FACTS_WAIT_MS);
    getMyPlayer(userId)
      .then(async (me) => {
        if (!me || cancelled) return;
        const [profile, details] = await Promise.all([
          fetchMyMemberProfile(me.playerId).then((row) => ({ row }), () => null),
          fetchMyPrivateDetails(me.playerId).catch(() => null),
        ]);
        if (cancelled) return;
        fetchedTab.current = tabRef.current;
        setFacts({
          userId,
          playerId: me.playerId,
          dateOfBirth: details?.date_of_birth ?? null,
          profileFilled: profile ? profileFilledCount(rowToProfile(profile.row)) : null,
        });
      })
      .catch(() => {}) // no member row, or the lookup failed: Rondo just has no personal tips
      .finally(finish);
    return () => {
      cancelled = true;
      clearTimeout(giveUp);
    };
  }, [userId]);

  // Look at the profile again when the visitor moves to another page (they may have just filled it in).
  const playerId = facts.userId === userId ? facts.playerId : null;
  useEffect(() => {
    if (!playerId || fetchedTab.current === activeTab) return undefined;
    fetchedTab.current = activeTab;
    let cancelled = false;
    fetchMyMemberProfile(playerId)
      .then((row) => {
        if (!cancelled) setFacts((prev) => ({ ...prev, profileFilled: profileFilledCount(rowToProfile(row)) }));
      })
      .catch(() => {}); // keep what we knew
    return () => {
      cancelled = true;
    };
  }, [playerId, activeTab]);

  const mine = facts.userId === userId;
  return {
    ready: !userId || doneFor === userId,
    dateOfBirth: mine ? facts.dateOfBirth : null,
    profileFilled: mine ? facts.profileFilled : null,
  };
};
