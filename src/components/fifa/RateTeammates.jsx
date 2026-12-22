import { Select } from "../ui/index.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchMyVotes, fetchPlayerRoles, fetchRatablePlayers, ratePlayer, removeMyVote } from "../../services/supabase/ratings";
import {
  STAT_KEYS,
  hasAllStats,
  overallRating,
  toNumericStats,
  validateRating,
} from "../../utils/fifa-cards.js";
import { buildRatingHints, hintsForPosition } from "../../utils/fifa-hints.js";
import { normalizeName } from "../../utils/member-match.js";
import { roleLabel } from "../../utils/player-roles.js";
import { FifaCard } from "./FifaCard.jsx";
import { RatingForm } from "./RatingForm.jsx";
import { RatingLegend } from "./RatingLegend.jsx";
import "./Fifa.css";

const EMPTY_FORM = { stats: Object.fromEntries(STAT_KEYS.map((key) => [key, ""])) };
const BLANK_STATS = Object.fromEntries(STAT_KEYS.map((key) => [key, "--"]));

const formFromVote = (vote) =>
  vote ? { stats: Object.fromEntries(STAT_KEYS.map((key) => [key, String(vote[key])])) } : EMPTY_FORM;

/**
 * Rate Teammates: pick a player, rate the six stats and watch the card build. The position is the
 * player's official role (set by an admin), not something the rater chooses; players without one
 * cannot be rated yet.
 * Your own ratings are shown below as cards (your numbers, not the averages) with Edit and Remove.
 * One rating per teammate: saving again replaces it. Props: userId, players (the leaderboard rows,
 * for the match-stat hints), seasonLabel.
 */
export const RateTeammates = ({ userId = null, players = [], seasonLabel = "this season" }) => {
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

  const hints = useMemo(() => {
    if (!selected) return {};
    const row = players.find((player) => normalizeName(player.name) === normalizeName(selected.name));
    return hintsForPosition(selectedRole?.position, buildRatingHints(row, players));
  }, [selected, selectedRole, players]);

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
  const previewStats = complete ? numeric : BLANK_STATS;

  const rated = others.filter((player) => voteByPlayer.has(player.id));

  return (
    <div className="fifa">
      <p className="fifa__muted">
        Rate your teammates out of 99. Other members never see your individual ratings, only the averages on the
        cards (an admin can see who rated whom). A card appears once 3 teammates have rated a player. You can
        change a rating any time.
      </p>

      <form className="fifa-rate" onSubmit={save} ref={formRef}>
        <div className="fifa-rate__inputs">
          <label className="fifa-form__field">
            <span className="fifa-form__title">Who are you rating?</span>
            <Select value={selectedId} disabled={busy} onChange={(e) => choose(e.target.value)} aria-label="Player to rate">
              <option value="">Choose a teammate...</option>
              {others.map((player) => {
                const official = roleByPlayer.get(player.id);
                return (
                  <option key={player.id} value={player.id} disabled={!official}>
                    {voteByPlayer.has(player.id) ? "✓ " : ""}
                    {player.name}
                    {official ? ` · ${roleLabel(official.position, official.player_type)}` : " · position not set yet"}
                  </option>
                );
              })}
            </Select>
          </label>

          {selected && !role ? (
            <p className="fifa__muted">An admin has not set {selected.name}'s position yet, so they cannot be rated for now.</p>
          ) : selected ? (
            <>
              <RatingForm role={role} form={form} hints={hints} disabled={busy} onStatChange={changeStat} />
              {Object.keys(hints).length ? <p className="fifa-form__hint">Hints use {seasonLabel} match stats. They are context, not the answer.</p> : null}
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
              <span className="fifa__caption">{complete ? "Your rating, as a card" : "Rate all six stats"}</span>
              {role ? <RatingLegend /> : null}
            </>
          ) : (
            <p className="fifa__muted">Choose a teammate to start.</p>
          )}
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
