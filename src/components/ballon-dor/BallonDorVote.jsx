import { useCallback, useEffect, useMemo, useState } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import {
  castBallonDorVotes,
  fetchBallonDorNominees,
  fetchMyBallonDorVotes,
  fetchOpenBallonDorSeasons,
} from "../../services/supabase/ballonDor.js";
import {
  assignChoice,
  ballotFromVotes,
  clearChoice,
  emptyBallot,
  isBallotComplete,
  isBallotSame,
  pickBallonDorSeason,
  visibleNominees,
  votingOpen,
} from "../../utils/ballon-dor.js";
import { MyTopThree } from "./MyTopThree.jsx";
import { VoteDesktop } from "./VoteDesktop.jsx";
import { VoteMobile } from "./VoteMobile.jsx";
import "./BallonDorVote.css";

/** Phones get their own layout; everything wider gets the card grid with a side ballot. */
const MOBILE_QUERY = "(max-width: 768px)";

/**
 * Members only. The Ballon d'Or voting page for the latest season that has left draft: pick a 1st, 2nd
 * and 3rd choice among the nominees (yourself included) and submit. While voting is open the ballot can
 * be changed; after it closes the page shows the nominees and your saved votes. Props: none (the
 * signed-in member is whoever the database sees).
 */
export const BallonDorVote = () => {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [data, setData] = useState({ status: "loading", season: null, nominees: [], error: "" });
  const [saved, setSaved] = useState(emptyBallot);
  const [ballot, setBallot] = useState(emptyBallot);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  // Someone who has voted sees "your top three"; this is true while they are changing it.
  const [editing, setEditing] = useState(false);
  // Re-checked every 15 seconds so the page switches to "closed" at the cut-off without a reload. This is
  // only the screen: the database refuses a late vote on its own clock.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const season = pickBallonDorSeason(await fetchOpenBallonDorSeasons());
        if (!season) return !cancelled && setData({ status: "none", season: null, nominees: [], error: "" });
        const [nominees, votes] = await Promise.all([fetchBallonDorNominees(season.season_year), fetchMyBallonDorVotes(season.season_year)]);
        if (cancelled) return undefined;
        const mine = ballotFromVotes(votes);
        setSaved(mine);
        setBallot(mine);
        setData({ status: "ready", season, nominees, error: "" });
      } catch (e) {
        if (!cancelled) setData({ status: "error", season: null, nominees: [], error: e?.message || "Could not load the Ballon d'Or." });
      }
      return undefined;
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const { season, nominees } = data;
  const byId = useMemo(() => new Map(nominees.map((nominee) => [nominee.player_id, nominee])), [nominees]);
  const shown = useMemo(() => visibleNominees(nominees, query), [nominees, query]);
  const canVote = votingOpen(season, now);
  const hasSaved = isBallotComplete(saved);

  const onPick = useCallback((choice, playerId) => {
    setNotice("");
    setError("");
    setBallot((prev) => assignChoice(prev, choice, playerId));
  }, []);
  const onClear = useCallback((choice) => {
    setNotice("");
    setBallot((prev) => clearChoice(prev, choice));
  }, []);

  const onSubmit = async () => {
    if (!canVote || !isBallotComplete(ballot)) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await castBallonDorVotes({ season: season.season_year, first: ballot[1], second: ballot[2], third: ballot[3] });
      const mine = ballotFromVotes(await fetchMyBallonDorVotes(season.season_year));
      setSaved(mine);
      setBallot(mine);
      setEditing(false);
      setNotice("Your vote is in. You can change it any time until voting closes.");
    } catch (e) {
      setError(e?.message || "Your vote could not be saved. Try again.");
      setNow(Date.now());
    } finally {
      setBusy(false);
    }
  };

  if (data.status === "loading") return <p className="fifa__muted">Loading...</p>;
  if (data.status === "error") return <p className="error-message">{data.error}</p>;
  if (data.status === "none") return <p className="fifa__muted">The Ballon d'Or is not open yet. Check back soon.</p>;

  const onChange = () => {
    setNotice("");
    setError("");
    setEditing(true);
  };
  const onCancel = () => {
    setBallot(saved);
    setError("");
    setEditing(false);
  };

  const title = season.title || `Ballon d'Or ${season.season_year}`;

  // After voting, a member sees only their own top three (built from their own saved ballot), not the nominee list.
  if (hasSaved && !editing) {
    const picks = Object.fromEntries(
      [[1, season.points_first], [2, season.points_second], [3, season.points_third]]
        .map(([choice, points]) => [choice, { nominee: byId.get(saved[choice]), points }])
    );
    if (Object.values(picks).every((pick) => pick.nominee)) {
      return <MyTopThree title={title} year={season.season_year} picks={picks} isMobile={isMobile} canChange={canVote} onChange={onChange} notice={notice} />;
    }
  }

  const vote = {
    season,
    title,
    hasSaved,
    onCancel,
    nominees,
    shown,
    ballot,
    query,
    setQuery,
    canVote,
    dirty: !isBallotSame(ballot, saved),
    busy,
    notice,
    error,
    byId,
    onPick,
    onClear,
    onSubmit,
  };
  return isMobile ? <VoteMobile vote={vote} /> : <VoteDesktop vote={vote} />;
};
