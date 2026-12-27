import { useCallback, useEffect, useState } from "react";
import {
  buildBallonDorNominees,
  fetchBallonDorNominees,
  fetchSeasonGameCounts,
  setBallonDorStatus,
  updateBallonDorSeason,
} from "../../../services/supabase/ballonDor.js";
import {
  ELIGIBILITY_BASES,
  STATUS_ACTIONS,
  STATUS_LABELS,
  TAB_VISIBILITY,
  formToPatch,
  isSeasonFormDirty,
  seasonToForm,
  settingsLocked,
  qualifiedVia,
  qualifyingThresholds,
  validateSeasonForm,
} from "../../../utils/ballon-dor.js";

const NumberField = ({ label, hint, value, onChange, min, max, disabled }) => (
  <label className="ballon-dor-admin__field">
    <span>{label}</span>
    <input type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
    {hint ? <small>{hint}</small> : null}
  </label>
);

const TabRow = ({ title, hint, visibility, label, onVisibility, onLabel }) => (
  <div className="ballon-dor-admin__tab-row">
    <label className="ballon-dor-admin__field">
      <span>{title}</span>
      <select value={visibility} onChange={(e) => onVisibility(e.target.value)}>
        {TAB_VISIBILITY.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
    <label className="ballon-dor-admin__field ballon-dor-admin__field--wide">
      <span>Tab name</span>
      <input type="text" maxLength={40} value={label} onChange={(e) => onLabel(e.target.value)} />
      <small>{hint}</small>
    </label>
  </div>
);

/**
 * Admin > Ballon d'Or > Configuration, for one season: the settings, the two member tabs (shown or hidden
 * separately, each with its own name), the nominee list built from that season's matches played, and the
 * voting status. Everything here is a column of ballon_dor_seasons, so SQL can change it too.
 */
export const BallonDorConfig = ({ season, onChanged }) => {
  const year = season.season_year;
  const [form, setForm] = useState(() => seasonToForm(season));
  const [nominees, setNominees] = useState([]);
  const [gameCounts, setGameCounts] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));
  const dirty = isSeasonFormDirty(form, season);
  const isDraft = season.status === "draft";
  const locked = settingsLocked(season.status);
  const cutoffEditable = season.status === "draft" || season.status === "voting";

  const loadNominees = useCallback(async () => {
    try {
      setNominees(await fetchBallonDorNominees(year));
      setGameCounts(await fetchSeasonGameCounts(year).catch(() => null));
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not load the nominees." });
    }
  }, [year]);

  useEffect(() => {
    loadNominees();
  }, [loadNominees]);

  const run = async (action, done) => {
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      const result = await action();
      setMessage({ kind: "info", text: done(result) });
      return true;
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "That did not work." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    const problem = validateSeasonForm(form, season);
    if (problem) return setMessage({ kind: "error", text: problem });
    const ok = await run(
      async () => {
        const saved = await updateBallonDorSeason(year, formToPatch(form));
        setForm(seasonToForm(saved)); // shows exactly what is stored (trimmed texts)
      },
      () => "Settings saved."
    );
    if (ok) onChanged();
    return undefined;
  };

  const build = async () => {
    const ok = await run(() => buildBallonDorNominees(year), (count) => `Nominee list built: ${count} players.`);
    if (ok) await loadNominees();
  };

  const changeStatus = async (action) => {
    if (action.confirm && !window.confirm(action.confirm)) return;
    const ok = await run(() => setBallonDorStatus(year, action.to), () => `Status is now "${STATUS_LABELS[action.to]}".`);
    if (ok) onChanged();
  };

  const thresholds = qualifyingThresholds(nominees, season.eligibility_pct, season.eligibility_basis, gameCounts);
  const allGames = season.eligibility_basis === "all_games";
  const actions = STATUS_ACTIONS[season.status] ?? [];
  const placesTooMany = nominees.length > 0 && Number(form.placesToPublish) > nominees.length;

  return (
    <div className="ballon-dor-admin__sections">
      <form className="ballon-dor-admin__card" onSubmit={save}>
        <h4>Settings for {year}</h4>
        <label className="ballon-dor-admin__field ballon-dor-admin__field--wide">
          <span>Page title</span>
          <input type="text" maxLength={120} value={form.title} onChange={(e) => set("title")(e.target.value)} placeholder="Shown at the top of the voting and results pages" />
        </label>
        {locked ? (
          <p className="player-admin-help">
            Points, places and the cut-off are locked while the results are being revealed, so nobody already shown can change
            place. To change them, set the season back to Closed in the Ceremony tab first. The title and the tabs can still be edited.
          </p>
        ) : null}
        <div className="ballon-dor-admin__grid">
          <NumberField label="Nominees: qualifying %" hint="Weekend and weekday matches are judged separately. Rebuild the nominee list after changing the % or what it is taken of." value={form.eligibilityPct} onChange={set("eligibilityPct")} min={1} max={100} disabled={locked} />
          <NumberField label="Places to publish" hint="Results show places 1 to this number." value={form.placesToPublish} onChange={set("placesToPublish")} min={1} max={50} disabled={locked} />
          <NumberField label="Points: 1st choice" value={form.pointsFirst} onChange={set("pointsFirst")} min={0} disabled={locked} />
          <NumberField label="Points: 2nd choice" value={form.pointsSecond} onChange={set("pointsSecond")} min={0} disabled={locked} />
          <NumberField label="Points: 3rd choice" value={form.pointsThird} onChange={set("pointsThird")} min={0} disabled={locked} />
        </div>

        <label className="ballon-dor-admin__field ballon-dor-admin__field--wide">
          <span>Voting cut-off (optional)</span>
          <input
            type="datetime-local"
            value={form.votingClosesAt}
            onChange={(e) => set("votingClosesAt")(e.target.value)}
            disabled={!cutoffEditable}
          />
          <small>
            When this time passes, no vote can be cast or changed, even if you have not pressed Stop voting. Leave it empty to
            keep voting open until you stop it. Uses your browser time zone.
          </small>
        </label>
        {form.votingClosesAt && cutoffEditable ? (
          <div className="player-admin-toolbar">
            <button type="button" className="btn btn-secondary" onClick={() => set("votingClosesAt")("")}>
              Clear cut-off
            </button>
          </div>
        ) : null}

        <fieldset className="ballon-dor-admin__basis" disabled={locked}>
          <legend>The qualifying % is taken...</legend>
          {ELIGIBILITY_BASES.map((basis) => (
            <label key={basis.id} className="player-admin-tracked">
              <input
                type="radio"
                name={`eligibility-basis-${year}`}
                value={basis.id}
                checked={form.eligibilityBasis === basis.id}
                onChange={() => set("eligibilityBasis")(basis.id)}
              />
              <span>
                {form.eligibilityPct || "?"}% {basis.label}
              </span>
            </label>
          ))}
        </fieldset>

        <h4>Member tabs</h4>
        <p className="player-admin-help">
          Each tab has its own visibility and its own name. A tab only appears once the season is out of draft. Both start
          hidden. "Admins only" shows the tab to admins alone, so you can rehearse the whole flow (vote, stop, reveal) before
          members can see it; afterwards clear the votes and set the season back to draft. It only hides the tab: switch it
          to Everyone when you are ready.
        </p>
        <TabRow
          title="Voting tab"
          hint='For example "Vote for your Ballon d&apos;Or" or "Your favourite for the season".'
          visibility={form.votingTabVisibility}
          label={form.votingTabLabel}
          onVisibility={set("votingTabVisibility")}
          onLabel={set("votingTabLabel")}
        />
        <TabRow
          title="Results tab"
          hint='For example "Ballon d&apos;Or results" or "The winners".'
          visibility={form.resultsTabVisibility}
          label={form.resultsTabLabel}
          onVisibility={set("resultsTabVisibility")}
          onLabel={set("resultsTabLabel")}
        />

        <div className="player-admin-toolbar">
          <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>
            {busy ? "Saving..." : "💾 Save settings"}
          </button>
          {dirty ? <button type="button" className="btn btn-secondary" onClick={() => setForm(seasonToForm(season))} disabled={busy}>Discard changes</button> : null}
          {dirty ? <span className="player-admin-help">Unsaved changes</span> : null}
        </div>
      </form>

      <section className="ballon-dor-admin__card">
        <h4>Voting status</h4>
        <p>
          <span className={`ballon-dor-admin__status ballon-dor-admin__status--${season.status}`}>{STATUS_LABELS[season.status] ?? season.status}</span>
        </p>
        {actions.length > 0 ? (
          <div className="player-admin-toolbar">
            {actions.map((action) => (
              <button key={action.to} type="button" className={`btn ${action.primary ? "btn-primary" : "btn-secondary"}`} onClick={() => changeStatus(action)} disabled={busy || dirty}>
                {action.label}
              </button>
            ))}
            {dirty ? <span className="player-admin-help">Save your settings first.</span> : null}
          </div>
        ) : (
          <p className="player-admin-help">The reveal is run from the Ceremony tab.</p>
        )}
        {isDraft ? (
          <p className="player-admin-help">Voting can be opened once the nominee list below is built (at least 3 players, and at least as many as the places to publish).</p>
        ) : null}
      </section>

      <section className="ballon-dor-admin__card">
        <h4>Nominees ({nominees.length})</h4>
        <p className="player-admin-help">
          Weekend and weekday matches in {year} are judged separately.{" "}
          {allGames
            ? "The games played that season in each kind set 100%"
            : "The top attendee in each kind sets 100%"}
          , and anyone who reached {season.eligibility_pct}% of that (rounded up) in either one is a nominee, listed once.
          Nothing else is checked. Stats are copied from the {year} leaderboard when you build the list and stay fixed once voting opens.
        </p>
        <div className="player-admin-toolbar">
          <button type="button" className="btn btn-secondary" onClick={build} disabled={busy || !isDraft || dirty}>
            {nominees.length > 0 ? "🔄 Rebuild nominee list" : "🧮 Build nominee list"}
          </button>
          {!isDraft ? <span className="player-admin-help">The list is frozen once voting has opened.</span> : null}
          {isDraft && dirty ? <span className="player-admin-help">Save your settings first: the list uses the saved percentage.</span> : null}
        </div>
        {nominees.length > 0 ? (
          <p className="player-admin-help">
            Weekend: {thresholds.minWeekend}+ matches ({allGames ? "games played" : "top attendee"} {thresholds.refWeekend}).
            Weekday: {thresholds.minWeekday}+ matches ({allGames ? "games played" : "top attendee"} {thresholds.refWeekday}).
          </p>
        ) : null}
        {placesTooMany ? (
          <p className="error-message">
            Places to publish ({form.placesToPublish}) is more than the {nominees.length} nominees. Lower it before opening voting.
          </p>
        ) : null}
        {nominees.length > 0 ? (
          <div className="player-admin-table-wrap">
            <table className="player-admin-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>Matches</th>
                  <th>Weekend</th>
                  <th>Weekday</th>
                  <th>Qualified via</th>
                  <th>Goals</th>
                  <th>Hat-tricks</th>
                  <th>Win %</th>
                  <th>Won</th>
                  <th>Clean sheets</th>
                </tr>
              </thead>
              <tbody>
                {nominees.map((nominee, index) => (
                  <tr key={nominee.player_id}>
                    <td>{index + 1}</td>
                    <td>
                      {nominee.player_name}
                      {nominee.is_goalkeeper ? <em> (GK)</em> : null}
                      {nominee.is_manual ? <em> (added by hand)</em> : null}
                    </td>
                    <td>{nominee.matches_played}</td>
                    <td>{nominee.weekend_matches}</td>
                    <td>{nominee.weekday_matches}</td>
                    <td>{qualifiedVia(nominee, thresholds) || "-"}</td>
                    <td>{nominee.goals}</td>
                    <td>{nominee.hat_tricks}</td>
                    <td>{Number(nominee.win_pct)}%</td>
                    <td>{nominee.wins}</td>
                    <td>{nominee.clean_sheets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="player-admin-help">No nominees yet.</p>
        )}
      </section>

      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};
