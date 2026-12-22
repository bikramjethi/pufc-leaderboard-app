import { useEffect, useState } from "react";
import { fetchPersonalization, saveYearInReviewSettings } from "../../services/supabase/personalization";
import {
  DEFAULT_PERSONALIZATION,
  MAX_REVIEW_YEAR,
  MIN_REVIEW_YEAR,
  describeReviewEnd,
  validateYearInReview,
} from "../../utils/personalization.js";

/**
 * Settings for the personal features members see. For now: the Year in Review (Rondo's
 * "Your <year> year in review" row). The last day it is offered is always 31 January of the year
 * after, so setting 2027 at the end of next year also moves the end date to January 2028.
 */
export const PersonalizationPanel = () => {
  const [saved, setSaved] = useState(DEFAULT_PERSONALIZATION.yearInReview);
  const [enabled, setEnabled] = useState(DEFAULT_PERSONALIZATION.yearInReview.enabled);
  const [year, setYear] = useState(String(DEFAULT_PERSONALIZATION.yearInReview.year));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchPersonalization()
      .then(({ yearInReview }) => {
        if (cancelled) return;
        setSaved(yearInReview);
        setEnabled(yearInReview.enabled);
        setYear(String(yearInReview.year));
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || "Could not load the saved settings. The defaults are shown.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = enabled !== saved.enabled || Number(year) !== saved.year;

  const handleSave = async (event) => {
    event.preventDefault();
    const problem = validateYearInReview({ year });
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const next = await saveYearInReviewSettings({ enabled, year: Number(year) });
      setSaved(next.yearInReview);
      setMessage("Saved. Members see the change the next time they open or reload the app.");
    } catch (e) {
      setError(e?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>✨ Personalization</h3>
      <p className="player-admin-help">Settings for the personal features members see when they are logged in.</p>

      <form onSubmit={handleSave}>
        <h4>🎬 Year in Review</h4>
        <p className="player-admin-help">
          Adds a "Your year in review" row to Rondo for logged-in members who played that year. Each member
          gets slides built from their own matches (months played, goals, streaks, awards and more) and can
          share them as images.
        </p>
        <label className="player-admin-tracked">
          <input type="checkbox" checked={enabled} disabled={loading} onChange={(e) => setEnabled(e.target.checked)} />
          Enabled
        </label>
        <div className="player-admin-add-row">
          <label>
            Year to review{" "}
            <input
              type="number"
              min={MIN_REVIEW_YEAR}
              max={MAX_REVIEW_YEAR}
              value={year}
              disabled={loading}
              onChange={(e) => setYear(e.target.value)}
            />
          </label>
        </div>
        <p className="player-admin-help">
          {validateYearInReview({ year }) ? null : `Offered until the end of ${describeReviewEnd(year)}, then it disappears by itself.`}
        </p>
        {error ? <div className="error-message">{error}</div> : null}
        {message ? <p className="player-admin-help">{message}</p> : null}
        <button type="submit" className="btn btn-primary" disabled={loading || saving || !dirty}>
          {saving ? "Saving..." : "Save"}
        </button>
      </form>
    </div>
  );
};
