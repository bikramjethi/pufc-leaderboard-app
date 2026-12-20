import { useEffect, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchMyMemberProfile, saveMemberProfile } from "../../services/supabase/data";
import {
  EMPTY_PROFILE,
  PROFILE_FIELDS,
  PROFILE_POSITIONS,
  profileFilledCount,
  profileToRow,
  rowToProfile,
  validateProfile,
} from "../../utils/member-profile.js";
import { PlayerProfileCard } from "../player-cards/PlayerProfileCard.jsx";
import "./MyProfile.css";

/** The member's own profile: optional fun details, with a live preview of their card. */
export const MyProfile = ({ userId }) => {
  const [identity, setIdentity] = useState(undefined); // undefined = loading, null = no member row
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [saved, setSaved] = useState(EMPTY_PROFILE);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getMyPlayer(userId);
        if (cancelled) return;
        if (!me) {
          setIdentity(null);
          return;
        }
        const row = await fetchMyMemberProfile(me.playerId);
        if (cancelled) return;
        const loaded = rowToProfile(row);
        setProfile(loaded);
        setSaved(loaded);
        setIdentity(me);
      } catch (e) {
        if (!cancelled) setLoadError(e?.message || "Could not load your profile.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const setField = (key, value) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
    setJustSaved(false);
  };

  const dirty = JSON.stringify(profile) !== JSON.stringify(saved);

  const handleSave = async (event) => {
    event.preventDefault();
    const problem = validateProfile(profile);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      await saveMemberProfile(identity.playerId, profileToRow(profile));
      setSaved(profile);
      setJustSaved(true);
    } catch (e) {
      setSaveError(e?.message || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <div className="my-profile">
        <div className="error-message">{loadError}</div>
      </div>
    );
  }
  if (identity === undefined) {
    return (
      <div className="my-profile">
        <p className="my-profile__hint">Loading your profile...</p>
      </div>
    );
  }
  if (identity === null) {
    return (
      <div className="my-profile">
        <p className="my-profile__hint">This login isn't linked to a player, so there is no profile to edit.</p>
      </div>
    );
  }

  return (
    <div className="my-profile">
      <header className="my-profile__header">
        <h2>My profile</h2>
        <p className="my-profile__hint">
          Everything here is optional. Whatever you fill in shows on your card on the Player Cards tab,
          which everyone can see. Clear a box and save to remove it.
        </p>
      </header>

      <div className="my-profile__layout">
        <form className="my-profile__form" onSubmit={handleSave}>
          {PROFILE_FIELDS.map((field) => (
            <label key={field.key} className="my-profile__field">
              <span>
                <span aria-hidden="true">{field.icon}</span> {field.label}
              </span>
              {field.type === "position" ? (
                <select value={profile[field.key]} onChange={(e) => setField(field.key, e.target.value)}>
                  <option value="">Not set</option>
                  {PROFILE_POSITIONS.map((position) => (
                    <option key={position} value={position}>
                      {position}
                    </option>
                  ))}
                </select>
              ) : field.multiline ? (
                <textarea
                  rows={3}
                  maxLength={field.maxLength}
                  value={profile[field.key]}
                  placeholder={field.placeholder}
                  onChange={(e) => setField(field.key, e.target.value)}
                />
              ) : (
                <input
                  type={field.type === "number" ? "number" : "text"}
                  min={field.type === "number" ? 1 : undefined}
                  max={field.type === "number" ? 99 : undefined}
                  maxLength={field.maxLength}
                  value={profile[field.key]}
                  placeholder={field.placeholder}
                  onChange={(e) => setField(field.key, e.target.value)}
                />
              )}
              {field.maxLength ? (
                <small className="my-profile__count">
                  {profile[field.key].length}/{field.maxLength}
                </small>
              ) : null}
            </label>
          ))}

          {saveError ? <div className="error-message">{saveError}</div> : null}
          <div className="my-profile__actions">
            <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
              {saving ? "Saving..." : "Save profile"}
            </button>
            {justSaved ? <span className="my-profile__saved">Saved ✓</span> : null}
            <span className="my-profile__hint">{profileFilledCount(profile)} of {PROFILE_FIELDS.length} filled</span>
          </div>
        </form>

        <div className="my-profile__preview">
          <h3 className="modal-section-title">Your card</h3>
          <PlayerProfileCard name={identity.playerName ?? ""} profile={profile} isMe />
        </div>
      </div>
    </div>
  );
};
