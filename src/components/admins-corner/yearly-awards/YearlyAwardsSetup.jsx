import { useEffect, useState } from "react";
import { Select } from "../../ui/index.js";
import { updateYearlyAwardSeason } from "../../../services/supabase/yearlyAwards.js";
import { fromLocalInput, toLocalInput } from "../../../utils/ballon-dor.js";
import { TAB_LABEL_MAX, TAB_VISIBILITY } from "../../../utils/yearly-awards.js";
import { YearlyAwardsList } from "./YearlyAwardsList.jsx";
import { YearlyAwardsPreview } from "./YearlyAwardsPreview.jsx";

const toForm = (season) => ({
  title: season.title ?? "",
  votingClosesAt: toLocalInput(season.voting_closes_at),
  tabVisibility: season.tab_visibility,
  tabLabel: season.tab_label,
});

const formProblem = (form) => {
  if (form.votingClosesAt && !fromLocalInput(form.votingClosesAt)) return "The cut-off is not a valid date and time.";
  const label = form.tabLabel.trim();
  if (label.length < 1 || label.length > TAB_LABEL_MAX) return `The tab needs a name of 1 to ${TAB_LABEL_MAX} characters.`;
  return "";
};

/** Admin: the season's title, cut-off and tab settings, and its list of awards. */
export const YearlyAwardsSetup = ({ season, awards, onAwardsChanged, onChanged }) => {
  const [form, setForm] = useState(() => toForm(season));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });
  const frozen = season.status === "published";
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(season));

  useEffect(() => {
    setForm(toForm(season));
  }, [season]);

  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = async (event) => {
    event.preventDefault();
    const problem = formProblem(form);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await updateYearlyAwardSeason(season.season_year, {
        title: form.title.trim(),
        voting_closes_at: fromLocalInput(form.votingClosesAt),
        tab_visibility: form.tabVisibility,
        tab_label: form.tabLabel.trim(),
      });
      await onChanged();
      setMessage({ kind: "info", text: "Settings saved." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the settings." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <div className="ballon-dor-admin__sections">
      <form className="ballon-dor-admin__card" onSubmit={save}>
        <h4>{season.season_year} settings</h4>
        <fieldset className="ballon-dor-admin__sections" disabled={frozen || busy}>
          <div className="ballon-dor-admin__grid">
            <label className="ballon-dor-admin__field ballon-dor-admin__field--wide">
              <span>Title (shown at the top of the page)</span>
              <input value={form.title} onChange={(e) => set("title")(e.target.value)} maxLength={80} />
            </label>
            <label className="ballon-dor-admin__field ballon-dor-admin__field--wide">
              <span>Voting cut-off (optional)</span>
              <input type="datetime-local" value={form.votingClosesAt} onChange={(e) => set("votingClosesAt")(e.target.value)} />
              <small>
                When this time passes, no vote can be cast or changed, even if you have not pressed Stop voting. Leave it empty to keep voting
                open until you stop it. Uses your browser time zone.
              </small>
            </label>
          </div>
          {form.votingClosesAt ? (
            <div className="player-admin-toolbar">
              <button type="button" className="btn btn-secondary" onClick={() => set("votingClosesAt")("")}>
                Clear cut-off
              </button>
            </div>
          ) : null}

          <h4>Member tab</h4>
          <p className="player-admin-help">
            The tab appears once the season is out of draft. "Admins only" lets you rehearse the whole flow before members can see it (clear
            the votes and go back to draft afterwards). Every visible season stays in the tab's season picker, so past winners are kept.
          </p>
          <div className="ballon-dor-admin__grid">
            <label className="ballon-dor-admin__field">
              <span>Who sees the tab</span>
              <Select value={form.tabVisibility} onChange={(e) => set("tabVisibility")(e.target.value)} aria-label="Who sees the Yearly Awards tab">
                {TAB_VISIBILITY.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="ballon-dor-admin__field">
              <span>Tab name</span>
              <input value={form.tabLabel} onChange={(e) => set("tabLabel")(e.target.value)} maxLength={TAB_LABEL_MAX} />
            </label>
          </div>
        </fieldset>
        <div className="player-admin-toolbar">
          <button type="submit" className="btn btn-primary" disabled={busy || frozen || !dirty}>
            {busy ? "Saving..." : "💾 Save settings"}
          </button>
          {dirty && !frozen ? (
            <button type="button" className="btn btn-secondary" onClick={() => setForm(toForm(season))} disabled={busy}>
              Discard changes
            </button>
          ) : null}
          {frozen ? <span className="player-admin-help">A published season is frozen. Unpublish it to change these.</span> : null}
        </div>
        {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
      </form>

      <YearlyAwardsList season={season} awards={awards} onChanged={onAwardsChanged} />
      <YearlyAwardsPreview season={season} awards={awards} />
    </div>
  );
};
