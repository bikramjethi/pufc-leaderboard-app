import { useCallback, useEffect, useMemo, useState } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import {
  castBallonDorVotes,
  fetchBallonDorClockOffset,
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
  sortNominees,
  statLeaders,
  toggleCompare,
  visibleNominees,
  votingOpen,
} from "../../utils/ballon-dor.js";
import { MyTopThree } from "./MyTopThree.jsx";
import { VoteDesktop } from "./VoteDesktop.jsx";
import { VoteMobile } from "./VoteMobile.jsx";
import "./BallonDorVote.css";
import "./BallonDorCompare.css";

/** Phones get their own layout; everything wider gets the card grid with a side ballot. */
const MOBILE_QUERY = "(max-width: 768px)";

/**
 * Members only. The Ballon d'Or voting page for the latest season that has left draft: pick a 1st, 2nd
 * and 3rd choice among the nominees (yourself included) and submit. While voting is open the ballot can
 * be changed; after it closes the page shows the nominees and your saved votes. Props: none (the
 * signed-in member is whoever the database sees). `onOpenYearlyAwards`, when given, adds a link to the
 * Yearly Awards tab at the top of the page.
 */
export const BallonDorVote = ({ onOpenYearlyAwards }) => {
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
  // Looking at the nominees: sort order, cards or table (desktop), and the players picked for a side-by-side (phones).
  const [sortKey, setSortKey] = useState("name");
  const [view, setView] = useState("cards");
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  // Re-checked every 15 seconds so the page switches to "closed" at the cut-off without a reload. This is
  // only the screen: the database refuses a late vote on its own clock.
  const [now, setNow] = useState(() => Date.now());
  // Database clock minus this device's clock, so the countdown and the open/closed switch follow the database.
  const [clockOffset, setClockOffset] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetchBallonDorClockOffset().then((offset) => !cancelled && setClockOffset(offset));
    return () => {
      cancelled = true;
    };
  }, []);
  // The countdown reached zero: re-check right away instead of waiting for the next 15 second tick.
  const onElapsed = useCallback(() => setNow(Date.now()), []);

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
  const shown = useMemo(() => sortNominees(visibleNominees(nominees, query), sortKey), [nominees, query, sortKey]);
  // Ranks are over every nominee, not just the ones the search leaves, so "#2 of 31" stays true while filtering.
  const leaders = useMemo(() => statLeaders(nominees), [nominees]);
  const compared = useMemo(() => compareIds.map((id) => byId.get(id)).filter(Boolean), [compareIds, byId]);
  const onToggleCompare = useCallback((id) => setCompareIds((prev) => toggleCompare(prev, id)), []);
  const onClearCompare = useCallback(() => {
    setCompareIds([]);
    setCompareOpen(false);
  }, []);
  const onRemoveCompare = useCallback((id) => {
    setCompareIds((prev) => {
      const next = prev.filter((existing) => existing !== id);
      if (next.length < 2) setCompareOpen(false);
      return next;
    });
  }, []);
  const canVote = votingOpen(season, now + clockOffset);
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
  const withLink = (page) => (
    <>
      {onOpenYearlyAwards ? (
        <p className="bd-awardslink">
          🎖️ Also open: the{" "}
          <button type="button" className="bd-awardslink__btn" onClick={onOpenYearlyAwards}>
            Yearly Awards
          </button>{" "}
          (Rookie of the Year, Fairplay, Unsung Hero and more).
        </p>
      ) : null}
      {page}
    </>
  );

  // After voting, a member sees only their own top three (built from their own saved ballot), not the nominee list.
  if (hasSaved && !editing) {
    const picks = Object.fromEntries(
      [[1, season.points_first], [2, season.points_second], [3, season.points_third]]
        .map(([choice, points]) => [choice, { nominee: byId.get(saved[choice]), points }])
    );
    if (Object.values(picks).every((pick) => pick.nominee)) {
      return withLink(<MyTopThree title={title} year={season.season_year} picks={picks} isMobile={isMobile} canChange={canVote} onChange={onChange} notice={notice} closesAt={season.voting_closes_at} clockOffset={clockOffset} onElapsed={onElapsed} />);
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
    leaders,
    clockOffset,
    onElapsed,
    sortKey,
    setSortKey,
    view,
    setView,
    compareIds,
    compared,
    compareOpen,
    setCompareOpen,
    onToggleCompare,
    onRemoveCompare,
    onClearCompare,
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
  return withLink(isMobile ? <VoteMobile vote={vote} /> : <VoteDesktop vote={vote} />);
};
