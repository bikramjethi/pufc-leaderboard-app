import { useState } from "react";
import { Select } from "../../ui/index.js";
import { addYearlyAward, deleteYearlyAward, updateYearlyAward } from "../../../services/supabase/yearlyAwards.js";
import { AWARD_DESCRIPTION_MAX, AWARD_LABEL_MAX, ELIGIBILITY_OPTIONS, awardProblem } from "../../../utils/yearly-awards.js";

const blankAward = { emoji: "🏅", label: "", description: "", eligibility: "everyone" };

const fieldsOf = (award) => ({ emoji: award.emoji, label: award.label, description: award.description, eligibility: award.eligibility });
const sameAward = (a, b) => a.emoji === b.emoji && a.label === b.label && a.description === b.description && a.eligibility === b.eligibility;

/** The four fields of one award, used for both an existing award and the "add" form. */
const AwardFields = ({ value, onChange, disabled }) => (
  <>
    <input className="ya-admin__emoji" value={value.emoji} onChange={(e) => onChange({ ...value, emoji: e.target.value })} disabled={disabled} aria-label="Emoji" maxLength={12} />
    <input className="ya-admin__label" value={value.label} onChange={(e) => onChange({ ...value, label: e.target.value })} disabled={disabled} aria-label="Award name" maxLength={AWARD_LABEL_MAX} placeholder="Award name" />
    <input
      className="ya-admin__desc"
      value={value.description}
      onChange={(e) => onChange({ ...value, description: e.target.value })}
      disabled={disabled}
      aria-label="Short description"
      maxLength={AWARD_DESCRIPTION_MAX}
      placeholder="Short description (optional)"
    />
    <Select value={value.eligibility} onChange={(e) => onChange({ ...value, eligibility: e.target.value })} disabled={disabled} aria-label="Who can be voted for" size="sm">
      {ELIGIBILITY_OPTIONS.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </Select>
  </>
);

/**
 * The awards of one season: rename, re-emoji, describe, choose who can be voted for, reorder, add and
 * remove. Edits stay on screen until you press "Save changes", which saves every award you changed; nothing is
 * saved by typing. Saved work is kept in the database, so a draft can be worked on over several days
 * before voting is opened. Structure (add, remove, reorder) changes only while the season is a draft; the
 * wording and who can be voted for can still be corrected until it is published.
 */
export const YearlyAwardsList = ({ season, awards, onChanged }) => {
  const editable = season.status === "draft";
  const textEditable = season.status !== "published";
  // Unsaved edits, by award id. An award is in here only while it differs from what is saved.
  const [drafts, setDrafts] = useState({});
  const [added, setAdded] = useState(blankAward);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  const valueOf = (award) => drafts[award.id] ?? fieldsOf(award);
  const dirtyAwards = awards.filter((award) => drafts[award.id] && !sameAward(drafts[award.id], award));
  const dirtyIds = new Set(dirtyAwards.map((award) => award.id));
  const problems = dirtyAwards.map((award) => awardProblem(valueOf(award))).filter(Boolean);

  const edit = (award, value) =>
    setDrafts((prev) => {
      const next = { ...prev };
      if (sameAward(value, award)) delete next[award.id];
      else next[award.id] = value;
      return next;
    });

  const run = async (action, done) => {
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await action();
      await onChanged();
      if (done) setMessage({ kind: "info", text: done });
      return true;
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "That did not work." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveAwards = async (list, done) => {
    // After voting opens, a different "who can be voted for" rule clears the votes already cast for that award.
    const clearing = !editable ? list.filter((award) => valueOf(award).eligibility !== award.eligibility) : [];
    if (clearing.length > 0 && !window.confirm(`Changing who can be voted for in ${clearing.map((award) => `"${award.label}"`).join(", ")} removes the votes already cast for ${clearing.length === 1 ? "it" : "them"}, because they may now be for someone who is no longer allowed. Continue?`)) return;
    const saved = [];
    const ok = await run(async () => {
      for (const award of list) {
        const value = valueOf(award);
        await updateYearlyAward(award.id, { ...value, emoji: value.emoji.trim(), label: value.label.trim() });
        saved.push(award.id);
      }
    }, done);
    // Whatever was saved is no longer an unsaved edit, also when a later one failed (then reload so the saved ones show).
    setDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !saved.includes(Number(id)))));
    if (!ok && saved.length > 0) await onChanged();
  };

  const add = async (event) => {
    event.preventDefault();
    const problem = awardProblem(added);
    if (problem) return setMessage({ kind: "error", text: problem });
    const next = (awards.at(-1)?.sort_order ?? 0) + 10;
    const ok = await run(() => addYearlyAward(season.season_year, { ...added, emoji: added.emoji.trim(), label: added.label.trim(), sort_order: next }), "Award added.");
    if (ok) setAdded(blankAward);
    return undefined;
  };

  const move = (id, step) => {
    const index = awards.findIndex((award) => award.id === id);
    const other = awards[index + step];
    if (index < 0 || !other) return undefined;
    // Swap the two sort positions (equal values are nudged apart so the order is always clear).
    const a = awards[index];
    const first = other.sort_order === a.sort_order ? a.sort_order + step : other.sort_order;
    return run(async () => {
      await updateYearlyAward(a.id, { sort_order: first });
      await updateYearlyAward(other.id, { sort_order: a.sort_order });
    });
  };

  const remove = (award) => {
    if (!window.confirm(`Remove "${award.label}" from ${season.season_year}?`)) return undefined;
    return run(() => deleteYearlyAward(award.id), "Award removed.");
  };

  return (
    <section className="ballon-dor-admin__card">
      <h4>Awards ({awards.length})</h4>
      <p className="player-admin-help">
        {editable
          ? "Each award has an emoji, a name, an optional short description (shown in brackets) and a rule for who can be voted for. Your edits are saved when you press Save changes, and stay in the draft for as long as you like: nothing is visible to members until you open voting."
          : textEditable
            ? "Voting has opened, so awards cannot be added, removed or reordered. You can still correct an award's emoji, name, description and who can be voted for (changing the last one removes the votes already cast for that award). To add or remove awards, stop voting and go back to draft (only possible while nobody has voted)."
            : "A published season is frozen. Unpublish it to change anything."}
      </p>

      {textEditable ? (
        <div className={`ya-admin__savebar${dirtyAwards.length > 0 ? " is-dirty" : ""}`} role="status">
          <span>
            {dirtyAwards.length > 0
              ? `${dirtyAwards.length} unsaved change${dirtyAwards.length === 1 ? "" : "s"}. They are lost if you leave this page without saving.`
              : "All changes saved."}
          </span>
          <span className="ya-admin__savebar-actions">
            {dirtyAwards.length > 0 ? (
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDrafts({})}>
                Discard
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" disabled={busy || dirtyAwards.length === 0 || problems.length > 0} title={problems[0]} onClick={() => saveAwards(dirtyAwards, `Saved ${dirtyAwards.length} change${dirtyAwards.length === 1 ? "" : "s"}.`)}>
              {busy ? "Saving..." : "💾 Save changes"}
            </button>
          </span>
        </div>
      ) : null}
      {problems.length > 0 ? <p className="error-message">{problems[0]}</p> : null}

      <div className="ya-admin__rows">
        {awards.map((award, index) => {
          const dirty = dirtyIds.has(award.id);
          return (
            <div key={award.id} className={`ya-admin__row${dirty ? " is-dirty" : ""}`}>
              <AwardFields value={valueOf(award)} onChange={(value) => edit(award, value)} disabled={!textEditable || busy} />
              <span className="ya-admin__actions">
                {dirty ? <span className="ya-admin__unsaved">Unsaved</span> : null}
                <button type="button" className="btn btn-secondary" disabled={!editable || busy || index === 0} onClick={() => move(award.id, -1)} aria-label={`Move ${award.label} up`}>▲</button>
                <button type="button" className="btn btn-secondary" disabled={!editable || busy || index === awards.length - 1} onClick={() => move(award.id, 1)} aria-label={`Move ${award.label} down`}>▼</button>
                <button type="button" className="btn btn-secondary" disabled={!editable || busy} onClick={() => remove(award)} aria-label={`Remove ${award.label}`}>🗑</button>
              </span>
            </div>
          );
        })}
      </div>

      {editable ? (
        <form onSubmit={add}>
          <h4>Add an award</h4>
          <div className="ya-admin__row">
            <AwardFields value={added} onChange={setAdded} disabled={busy} />
            <span className="ya-admin__actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                ➕ Add
              </button>
            </span>
          </div>
        </form>
      ) : null}
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </section>
  );
};
