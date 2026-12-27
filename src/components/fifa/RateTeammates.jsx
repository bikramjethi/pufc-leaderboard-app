import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchMyVotes, fetchPlayerRoles, fetchRatablePlayers, ratePlayer, removeMyVote } from "../../services/supabase/ratings";
import {
  RATING_MAX,
  RATING_MIN,
  STAT_KEYS,
  hasAllStats,
  overallRating,
  toNumericStats,
  validateRating,
} from "../../utils/fifa-cards.js";
import { roleLabel } from "../../utils/player-roles.js";
import { listSeasonYears, loadSeasonMatches } from "../../services/season-matches.js";
import { sharedMatches, sortBySharedMatches } from "../../utils/shared-matches.js";
import { normalizeName } from "../../utils/member-match.js";
import { FifaCard } from "./FifaCard.jsx";
import { RatingForm } from "./RatingForm.jsx";
import { RatingLegend } from "./RatingLegend.jsx";
import "./Fifa.css";

const EMPTY_FORM = { stats: Object.fromEntries(STAT_KEYS.map((key) => [key, ""])) };
const BLANK_STATS = Object.fromEntries(STAT_KEYS.map((key) => [key, "--"]));

const matchesWith = (shared, name) => shared.get(normalizeName(name)) ?? 0;

const formFromVote = (vote) =>
  vote ? { stats: Object.fromEntries(STAT_KEYS.map((key) => [key, String(vote[key])])) } : EMPTY_FORM;

/**
 * Rate Teammates: tap a player's name chip (all ratable players are listed at once), rate the six stats and watch the card build. The position is the
 * player's official role (set by an admin), not something the rater chooses; players without one
 * cannot be rated yet.
 * Your own ratings are shown below as cards (your numbers, not the averages) with Edit and Remove.
 * One rating per teammate: saving again replaces it. Props: userId. No performance stats are shown
 * while rating, on purpose: raters should go by what they see, not by the numbers. The only match
 * figure is how many matches the rater shared with each player (same game, teammates or opponents); it also orders the chips.
 */
export const RateTeammates = ({ userId = null }) => {
  const [me, setMe] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [votes, setVotes] = useState([]);
  const [roles, setRoles] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const formRef = useRef(null);
  // Matches the rater shared with each player (same game, either team), over every season (null until loaded).
  const [shared, setShared] = useState(null);

  const voteByPlayer = useMemo(() => new Map(votes.map((vote) => [vote.player_id, vote])), [votes]);
  const others = useMemo(() => candidates.filter((player) => player.id !== me?.playerId), [candidates, me]);
  const selected = others.find((player) => String(player.id) === String(selectedId)) ?? null;
  const roleByPlayer = useMemo(() => new Map(roles.map((role) => [role.player_id, role])), [roles]);
  const selectedRole = selected ? roleByPlayer.get(selected.id) ?? null : null;
  const role = selectedRole ? { position: selectedRole.position, playerType: selectedRole.player_type } : null;

  const loadAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    try {
      const [player, list, mine, officialRoles] = await Promise.all([
        getMyPlayer(userId),
        fetchRatablePlayers(),
        fetchMyVotes(),
        fetchPlayerRoles(),
      ]);
      setMe(player);
      setCandidates(list);
      setVotes(mine);
      setRoles(officialRoles);
      setError("");
    } catch (e) {
      setError(e?.message || "Could not load the ratings.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const myName = me?.playerName ?? null;
  useEffect(() => {
    if (!myName) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const years = await listSeasonYears();
        const sheets = await Promise.all(years.map((year) => loadSeasonMatches(year)));
        if (!cancelled) setShared(sharedMatches(sheets.flat(), myName));
      } catch {
        // without the match sheets the list stays A to Z, with no counts
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [myName]);

  const choose = (id) => {
    setSelectedId(id);
    setForm(formFromVote(voteByPlayer.get(Number(id))));
    setNotice("");
    setError("");
  };

  const changeStat = (key, value) => setForm((prev) => ({ ...prev, stats: { ...prev.stats, [key]: value } }));

  const run = async (action, doneText) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await loadAll();
      setNotice(doneText);
      return true;
    } catch (e) {
      setError(e?.message || "That did not work.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (!role) return setError("This player's position has not been set yet.");
    const problem = validateRating({ position: role.position, stats: form.stats });
    if (problem) return setError(problem);
    await run(
      () => ratePlayer({ playerId: selected.id, stats: toNumericStats(form.stats) }),
      `Saved. Your rating of ${selected.name} is up to date.`
    );
    return undefined;
  };

  const remove = async (player) => {
    if (!window.confirm(`Remove your rating of ${player.name}?`)) return;
    if (await run(() => removeMyVote(player.id), `Removed your rating of ${player.name}.`) && String(player.id) === String(selectedId)) {
      setForm(EMPTY_FORM);
    }
  };

  if (!userId) return <p className="fifa__muted">Log in as a member to rate your teammates.</p>;
  if (loading) return <p className="fifa__muted">Loading...</p>;
  if (!me) return <p className="fifa__muted">Your login is not linked to a player, so you cannot rate teammates.</p>;

  const numeric = toNumericStats(form.stats);
  const complete = Boolean(role) && hasAllStats(numeric);
  const previewOvr = complete ? overallRating(role.position, numeric) : "--";
  // The card fills in as stats are set; the overall rating (and the tier colour) appears once all six are.
  const isSet = (key) => form.stats[key] !== "" && Number.isFinite(numeric[key]) && numeric[key] >= RATING_MIN && numeric[key] <= RATING_MAX;
  const setCount = STAT_KEYS.filter(isSet).length;
  const previewStats = Object.fromEntries(STAT_KEYS.map((key) => [key, isSet(key) ? numeric[key] : BLANK_STATS[key]]));

  const rated = others.filter((player) => voteByPlayer.has(player.id));
  // Only players with an official position can be rated. Two sections: the not-yet-rated on top (most shared
  // matches first), then the already-rated, A to Z (easy to find).
  const ratablePlayers = others.filter((player) => roleByPlayer.has(player.id));
  const notRatedYet = sortBySharedMatches(
    ratablePlayers.filter((player) => !voteByPlayer.has(player.id)),
    shared
  );
  const alreadyRated = ratablePlayers.filter((player) => voteByPlayer.has(player.id)).sort((a, b) => a.name.localeCompare(b.name));
  const unassignedCount = others.length - ratablePlayers.length;

  const renderChips = (players) => (
    <ul className="fifa-picker__list">
      {players.map((player) => {
        const official = roleByPlayer.get(player.id);
        const isSelected = player.id === selected?.id;
        return (
          <li key={player.id}>
            <button
              type="button"
              className={`fifa-picker__chip${isSelected ? " is-selected" : ""}${voteByPlayer.has(player.id) ? " is-rated" : ""}`}
              aria-pressed={isSelected}
              disabled={busy}
              onClick={() => choose(String(player.id))}
            >
              {voteByPlayer.has(player.id) ? <span aria-label="Rated">✓</span> : null}
              <span>{player.name}</span>
              <small>{roleLabel(official.position, official.player_type)}</small>
              {shared ? (
                <small className="fifa-picker__shared">
                  {matchesWith(shared, player.name)} {matchesWith(shared, player.name) === 1 ? "shared match" : "shared matches"}
                </small>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="fifa">
      <p className="fifa__muted">
        Rate your teammates out of 99. Other members never see your individual ratings, only the averages on the
        cards (an admin can see who rated whom). A card appears once 3 teammates have rated a player. You can
        change a rating any time.
      </p>

      <div data-tour="rate-picker">
        {notRatedYet.length > 0 ? (
          <section className="fifa-picker" aria-labelledby="fifa-unrated-title">
            <h3 className="fifa-form__title" id="fifa-unrated-title">Not rated yet ({notRatedYet.length}). Tap a teammate.</h3>
            {renderChips(notRatedYet)}
          </section>
        ) : null}
        {alreadyRated.length > 0 ? (
          <section className="fifa-picker" aria-labelledby="fifa-picker-title">
            <h3 className="fifa-form__title" id="fifa-picker-title">Who are you rating? Tap a teammate.</h3>
            {renderChips(alreadyRated)}
          </section>
        ) : null}
        {unassignedCount > 0 ? (
          <p className="fifa__muted">
            {unassignedCount} {unassignedCount === 1 ? "player is" : "players are"} not listed because an admin has not set their position yet.
          </p>
        ) : null}
      </div>

      <form className="fifa-rate" onSubmit={save} ref={formRef}>
        <div className="fifa-rate__inputs">
          {selected && !role ? (
            <p className="fifa__muted">An admin has not set {selected.name}'s position yet, so they cannot be rated for now.</p>
          ) : selected ? (
            <>
              <RatingForm role={role} form={form} disabled={busy} onStatChange={changeStat} />
              {error ? <div className="error-message">{error}</div> : null}
              {notice ? <div className="info-message">{notice}</div> : null}
              <div className="fifa-rate__actions">
                <button type="submit" className="fifa-btn fifa-btn--primary" disabled={busy || !role}>
                  {busy ? "Saving..." : voteByPlayer.has(selected.id) ? "Update rating" : "Save rating"}
                </button>
                {voteByPlayer.has(selected.id) ? (
                  <button type="button" className="fifa-btn fifa-btn--ghost" disabled={busy} onClick={() => remove(selected)}>
                    Remove my rating
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <>
              {error ? <div className="error-message">{error}</div> : null}
              {notice ? <div className="info-message">{notice}</div> : null}
            </>
          )}
        </div>

        <div className="fifa-rate__preview">
          {selected ? (
            <>
              <FifaCard name={selected.name} position={role?.position || "POS"} playerType={role?.playerType} stats={previewStats} ovr={previewOvr} photo={selected.photo} />
              <span className="fifa__caption">{complete ? "Your rating, as a card" : `${setCount} of ${STAT_KEYS.length} stats rated. Rate all six to see the card.`}</span>
            </>
          ) : (
            <p className="fifa__muted">Choose a teammate to start.</p>
          )}
          <RatingLegend />
        </div>
      </form>

      <section>
        <h3 className="fifa__section-title">Your ratings ({rated.length})</h3>
        {rated.length === 0 ? (
          <p className="fifa__muted">You have not rated anyone yet.</p>
        ) : (
          <ul className="fifa__grid">
            {rated.map((player) => {
              const vote = voteByPlayer.get(player.id);
              const stats = Object.fromEntries(STAT_KEYS.map((key) => [key, vote[key]]));
              const official = roleByPlayer.get(player.id);
              const position = official?.position ?? vote.position;
              return (
                <li className="fifa__cell" key={player.id}>
                  <FifaCard name={player.name} position={position} playerType={official?.player_type} stats={stats} ovr={overallRating(position, stats)} photo={player.photo} />
                  <div className="fifa__row-actions">
                    <button
                      type="button"
                      className="fifa-btn fifa-btn--small"
                      onClick={() => {
                        choose(String(player.id));
                        formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                    >
                      Edit
                    </button>
                    <button type="button" className="fifa-btn fifa-btn--small fifa-btn--ghost" disabled={busy} onClick={() => remove(player)}>
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
