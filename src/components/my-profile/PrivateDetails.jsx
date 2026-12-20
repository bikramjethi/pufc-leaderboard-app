import { useEffect, useState } from "react";
import { fetchMyPrivateDetails, saveMyPrivateDetails } from "../../services/supabase/data";

const MIN_DATE = "1920-01-01";
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Details only the member (and admins) can see, with their own Save button. Not shown on the card
 * and not readable through the public profile table. Currently just the date of birth.
 */
export const PrivateDetails = ({ playerId }) => {
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [saved, setSaved] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchMyPrivateDetails(playerId)
      .then((row) => {
        if (cancelled) return;
        const value = row?.date_of_birth ?? "";
        setDateOfBirth(value);
        setSaved(value);
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || "Could not load your private details.");
      });
    return () => {
      cancelled = true;
    };
  }, [playerId]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (dateOfBirth && (dateOfBirth < MIN_DATE || dateOfBirth > today())) {
      setError("Enter a real date of birth.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await saveMyPrivateDetails(playerId, { dateOfBirth });
      setSaved(dateOfBirth);
      setJustSaved(true);
    } catch (e) {
      setError(e?.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="my-profile__private" onSubmit={handleSave}>
      <h3>🔒 Private details</h3>
      <p className="my-profile__hint">Only you and the admins can see these. They never show on your card.</p>
      <label className="my-profile__field">
        <span>
          <span aria-hidden="true">🎂</span> Date of birth
        </span>
        <input
          type="date"
          min={MIN_DATE}
          max={today()}
          value={dateOfBirth}
          disabled={!loaded && !error}
          onChange={(e) => {
            setDateOfBirth(e.target.value);
            setJustSaved(false);
          }}
        />
      </label>
      {error ? <div className="error-message">{error}</div> : null}
      <div className="my-profile__actions">
        <button type="submit" className="btn btn-primary" disabled={saving || !loaded || dateOfBirth === saved}>
          {saving ? "Saving..." : "Save date of birth"}
        </button>
        {justSaved ? <span className="my-profile__saved">Saved ✓</span> : null}
      </div>
    </form>
  );
};
