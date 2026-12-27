import { useEffect, useState } from "react";
import { fetchBallonDorResults, fetchOpenBallonDorSeasons } from "../services/supabase/ballonDor.js";
import { ballonDorAwardRecord } from "../utils/ballon-dor.js";

/** The podiums change once a year, and several screens ask at the same time, so they share one result for a few minutes. */
const TTL_MS = 5 * 60_000;
let cache = null;

const loadFinishedPodiums = async () => {
  const finished = (await fetchOpenBallonDorSeasons()).filter((season) => season.status === "final");
  const records = await Promise.all(finished.map(async (season) => ballonDorAwardRecord(season, await fetchBallonDorResults(season.season_year))));
  return records.filter((record) => record.ballonDorWinners.length > 0);
};

/**
 * The Ballon d'Or podium (1st to 3rd) of every season whose result has been published as final, shaped
 * like entries of annual-awards-data.json: [{ year, ballonDorWinners }]. Annual Awards and the Ballon d'Or
 * badge lay these over the static file (mergeBallonDorAwards), so a finished vote needs no file edit.
 * Fails quietly to [] (Supabase off, tables missing, offline): the static awards still show.
 */
export const useBallonDorAwards = () => {
  const [records, setRecords] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (!cache || Date.now() - cache.at > TTL_MS) {
      cache = {
        at: Date.now(),
        promise: loadFinishedPodiums().catch(() => {
          cache = null;
          return [];
        }),
      };
    }
    cache.promise.then((loaded) => {
      if (!cancelled) setRecords(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return records;
};
