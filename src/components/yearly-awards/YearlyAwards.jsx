import { useCallback, useEffect, useState } from "react";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { fetchBallonDorClockOffset } from "../../services/supabase/ballonDor.js";
import {
  castYearlyAwardVotes,
  fetchMyYearlyAwardVotes,
  fetchOpenYearlyAwardSeasons,
  fetchYearlyAwardCandidates,
  fetchYearlyAwardResults,
  fetchYearlyAwards,
} from "../../services/supabase/yearlyAwards.js";
import {
  ballotFromVotes,
  groupCandidates,
  groupResults,
  isBallotSame,
  picksFromBallot,
  visibleYearlySeasons,
  withPick,
  yearlyVotingOpen,
} from "../../utils/yearly-awards.js";
import { Select } from "../ui/index.js";
import { YearlyResults } from "./YearlyResults.jsx";
import { YearlyVoteDesktop } from "./YearlyVoteDesktop.jsx";
import { YearlyVoteMobile } from "./YearlyVoteMobile.jsx";
import "../ballon-dor/BallonDorVote.css";
import "../ballon-dor/BallonDorResults.css";
import "./YearlyAwards.css";

const MOBILE_QUERY = "(max-width: 768px)";

/**
 * The club's yearly awards. Public (guests too) for the winners of a published season; members vote here
 * while a season is open: one dropdown per award, change it any time until voting closes. Every visible
 * season stays reachable from the season picker, so past winners are kept. Props: `signedIn` (a member
 * session exists) and `isAdmin` (sees seasons switched to "admins only").
 */
export const YearlyAwards = ({ signedIn = false, isAdmin = false }) => {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [seasons, setSeasons] = useState({ status: "loading", list: [], error: "" });
  const [year, setYear] = useState(null);
  const [detail, setDetail] = useState({ status: "loading", awards: [], candidates: {}, results: [], error: "" });
  const [saved, setSaved] = useState({});
  const [ballot, setBallot] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  // The screen switches to "closed" at the cut-off on its own; the database refuses a late vote on its own clock.
  const [now, setNow] = useState(() => Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const onElapsed = useCallback(() => setNow(Date.now()), []);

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = visibleYearlySeasons(await fetchOpenYearlyAwardSeasons(), { isAdmin });
        if (cancelled) return;
        setSeasons({ status: "ready", list, error: "" });
        setYear((current) => (list.some((season) => season.season_year === current) ? current : (list[0]?.season_year ?? null)));
      } catch (e) {
        if (!cancelled) setSeasons({ status: "error", list: [], error: e?.message || "Could not load the Yearly Awards." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const season = seasons.list.find((row) => row.season_year === year) ?? null;
  const status = season?.status ?? null;

  useEffect(() => {
    if (!season) return undefined;
    let cancelled = false;
    setDetail({ status: "loading", awards: [], candidates: {}, results: [], error: "" });
    setNotice("");
    setError("");
    (async () => {
      try {
        const awards = await fetchYearlyAwards(season.season_year);
        let candidates = {};
        let mine = {};
        let results = [];
        if (season.status === "published") {
          results = groupResults(await fetchYearlyAwardResults(season.season_year));
        } else if (season.status === "voting" && signedIn) {
          const [rows, votes] = await Promise.all([fetchYearlyAwardCandidates(season.season_year), fetchMyYearlyAwardVotes(season.season_year)]);
          candidates = groupCandidates(rows);
          mine = ballotFromVotes(votes);
        }
        if (cancelled) return;
        setSaved(mine);
        setBallot(mine);
        setDetail({ status: "ready", awards, candidates, results, error: "" });
      } catch (e) {
        if (!cancelled) setDetail({ status: "error", awards: [], candidates: {}, results: [], error: e?.message || "Could not load the awards." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [season, signedIn]);

  const canVote = signedIn && yearlyVotingOpen(season, now + clockOffset);
  const dirty = !isBallotSame(ballot, saved);

  const onPick = useCallback((awardId, playerId) => {
    setNotice("");
    setError("");
    setBallot((prev) => withPick(prev, awardId, playerId));
  }, []);
  const onReset = useCallback(() => {
    setBallot(saved);
    setError("");
  }, [saved]);

  const onSubmit = async () => {
    if (!canVote || !dirty) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await castYearlyAwardVotes({ season: season.season_year, picks: picksFromBallot(ballot) });
      const mine = ballotFromVotes(await fetchMyYearlyAwardVotes(season.season_year));
      setSaved(mine);
      setBallot(mine);
      setNotice("Your votes are in. You can change them any time until voting closes.");
    } catch (e) {
      setError(e?.message || "Your votes could not be saved. Try again.");
      setNow(Date.now());
    } finally {
      setBusy(false);
    }
  };

  const vote = {
    season,
    title: season?.title || `Yearly Awards ${season?.season_year ?? ""}`.trim(),
    awards: detail.awards,
    candidates: detail.candidates,
    ballot,
    dirty,
    busy,
    canVote,
    notice,
    error,
    clockOffset,
    onElapsed,
    onPick,
    onReset,
    onSubmit,
  };

  if (seasons.status === "loading") return <p className="fifa__muted">Loading...</p>;
  if (seasons.status === "error") return <p className="error-message">{seasons.error}</p>;
  if (!season) return <p className="fifa__muted">The Yearly Awards are not open yet. Check back soon.</p>;

  const picker =
    seasons.list.length > 1 ? (
      <label className="ya-season">
        <span>Season</span>
        <Select value={season.season_year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Season">
          {seasons.list.map((row) => (
            <option key={row.season_year} value={row.season_year}>
              {row.season_year}
            </option>
          ))}
        </Select>
      </label>
    ) : null;

  let body;
  if (detail.status === "loading") body = <p className="fifa__muted">Loading...</p>;
  else if (detail.status === "error") body = <p className="error-message">{detail.error}</p>;
  else if (status === "published") body = <YearlyResults title={vote.title} awards={detail.results} />;
  else if (status === "voting" && !signedIn) body = <p className="fifa__muted">Sign in as a member to vote in the {season.season_year} awards.</p>;
  // After the cut-off (before an admin presses Stop) the layouts still show the awards, with voting switched off.
  else if (status === "voting") body = isMobile ? <YearlyVoteMobile vote={vote} /> : <YearlyVoteDesktop vote={vote} />;
  else body = <p className="fifa__muted">Voting for the {season.season_year} awards has closed. The winners will be announced here.</p>;

  return (
    <section className="ya-root">
      {picker}
      {body}
    </section>
  );
};
