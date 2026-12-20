import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildSnapshot,
  diffSnapshots,
  readSnapshot,
  writeSnapshot,
} from "../utils/member-visit.js";

/**
 * What changed for a member since they were last here, on this browser.
 *
 * The baseline is the snapshot saved when the member last left the page (tab hidden or closed);
 * it is read once per login and compared with the live data. `season` must be the season being
 * tracked (null while another view, such as All-Time, is selected, which neither compares nor
 * saves). Returns null until there is a comparable baseline.
 */
export const useSinceLastVisit = ({ userId, memberName, players, season }) => {
  const [baseline, setBaseline] = useState(null);
  const latestRef = useRef(null);

  const current = useMemo(
    () => (userId && memberName && season ? buildSnapshot({ season, players, memberName }) : null),
    [userId, memberName, players, season]
  );
  useEffect(() => {
    setBaseline(userId ? readSnapshot(userId) : null);
    latestRef.current = null;
  }, [userId]);

  // Keep the last real snapshot: browsing another season later must not wipe it.
  useEffect(() => {
    if (current) latestRef.current = current;
  }, [current]);

  useEffect(() => {
    if (!userId) return undefined;
    const save = () => {
      if (latestRef.current) writeSnapshot(userId, latestRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
    };
  }, [userId]);

  return useMemo(() => diffSnapshots(baseline, current), [baseline, current]);
};
