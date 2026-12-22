import { Select } from "../ui/index.js";
import { Fragment, useEffect, useMemo, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchPlayerRoles } from "../../services/supabase/ratings";
import { roleLabel } from "../../utils/player-roles.js";
import { fetchMemberProfiles, fetchMyMemberProfile, saveMemberProfile } from "../../services/supabase/data";
import {
  EMPTY_PROFILE,
  PROFILE_COUNTED_TOTAL,
  photoFromRow,
  PROFILE_SECTIONS,
  profileFilledCount,
  profileToRow,
  rowToProfile,
  validateProfile,
} from "../../utils/member-profile.js";
import { playerChoices } from "../../utils/player-cards.js";
import { normalizeName } from "../../utils/member-match.js";
import { usePlayerBadges } from "../../hooks/usePlayerBadges.js";
import { badgesFor } from "../../utils/player-badges.js";
import { getDisplayName } from "../../utils/playerDisplayName";
import { PlayerProfileCard } from "../player-cards/PlayerProfileCard.jsx";
import { PhotoUpload } from "./PhotoUpload.jsx";
import { ChangePassword } from "./ChangePassword.jsx";
import { PrivateDetails } from "./PrivateDetails.jsx";
import "./MyProfile.css";

/**
 * The member's own profile: optional fun details, with a live preview of their card. `players` is
 * the career list (all seasons combined): it feeds the "pick a teammate" answers and the card's totals.
 */
export const MyProfile = ({ userId, players = [], seasonDataMap = null }) => {
  const [identity, setIdentity] = useState(undefined); // undefined = loading, null = no member row
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [saved, setSaved] = useState(EMPTY_PROFILE);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [photo, setPhoto] = useState(null); // { path, version } of the uploaded photo, if any
  // Everyone's saved profiles, only to work out the badges that depend on them.
  const [allProfileRows, setAllProfileRows] = useState(null);
  // The player's official position, if an admin has set one (it then replaces "Best position").
  const [role, setRole] = useState(null);
  const badgesByPlayer = usePlayerBadges({ seasonDataMap, profileRows: allProfileRows });
  const myStats = useMemo(() => {
    const me = players.find((p) => normalizeName(p.name) === normalizeName(identity?.playerName));
    return me ? { goals: Number(me.goals) || 0, matches: Number(me.matches) || 0 } : null;
  }, [players, identity?.playerName]);

  useEffect(() => {
    let cancelled = false;
    fetchMemberProfiles()
      .then((rows) => {
        if (!cancelled) setAllProfileRows(rows);
      })
      .catch(() => {}); // badges simply skip the profile ones
    return () => {
      cancelled = true;
    };
  }, [justSaved]);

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
        setPhoto(photoFromRow(row));
        setIdentity(me);
        fetchPlayerRoles()
          .then((rows) => {
            const mine = rows.find((r) => r.player_id === me.playerId);
            if (!cancelled) setRole(mine ? { position: mine.position, playerType: mine.player_type } : null);
          })
          .catch(() => {}); // without it the free-text field simply stays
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
          Everything here is optional. Whatever you fill in shows on your card on the Profile Cards tab,
          which everyone can see. Clear a box and save to remove it.
        </p>
      </header>

      <div className="my-profile__layout">
        <div className="my-profile__main">
        <PhotoUpload
          playerId={identity.playerId}
          playerName={identity.playerName ?? ""}
          photo={photo}
          onChange={setPhoto}
        />
        <form className="my-profile__form" onSubmit={handleSave}>
          {PROFILE_SECTIONS.map((section) => (
            <Fragment key={section.id}>
              <div className="my-profile__group">
                <h3>{section.title}</h3>
                {section.hint ? <p className="my-profile__hint">{section.hint}</p> : null}
              </div>
              {section.fields.map((field) =>
                field.key === "bestPosition" && role ? (
                  <div key={field.key} className="my-profile__field">
                    <span>
                      <span aria-hidden="true">{field.icon}</span> Position
                    </span>
                    <strong className="my-profile__static">{roleLabel(role.position, role.playerType)}</strong>
                    <small className="my-profile__count">Set by an admin</small>
                  </div>
                ) : (
                <label
                  key={field.key}
                  className={`my-profile__field${field.multiline || field.type === "player" ? " my-profile__field--wide" : ""}`}
                >
                  <span>
                    <span aria-hidden="true">{field.icon}</span> {field.label}
                  </span>
                  {field.type === "player" ? (
                    <Select
                      value={profile[field.key]}
                      onChange={(e) => setField(field.key, e.target.value)}
                    >
                      <option value="">Not saying</option>
                      {playerChoices(players, identity.playerName, profile[field.key]).map((name) => (
                        <option key={name} value={name}>
                          {getDisplayName(name)}
                        </option>
                      ))}
                    </Select>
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
                  {field.maxLength && field.type !== "player" ? (
                    <small className="my-profile__count">
                      {profile[field.key].length}/{field.maxLength}
                    </small>
                  ) : null}
                </label>
                )
              )}
            </Fragment>
          ))}

          {saveError ? <div className="error-message">{saveError}</div> : null}
          <div className="my-profile__actions">
            <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
              {saving ? "Saving..." : "Save profile"}
            </button>
            {justSaved ? <span className="my-profile__saved">Saved ✓</span> : null}
            <span className="my-profile__hint">{profileFilledCount(profile)} of {PROFILE_COUNTED_TOTAL} filled</span>
          </div>
        </form>
        <PrivateDetails playerId={identity.playerId} />
        </div>

        <div className="my-profile__preview">
          <ChangePassword />
          <h3 className="modal-section-title">Your card</h3>
          <PlayerProfileCard
            name={identity.playerName ?? ""}
            profile={profile}
            photo={photo}
            stats={myStats}
            isMe
            role={role}
            expanded
            badges={badgesFor(badgesByPlayer, identity.playerName)}
          />
        </div>
      </div>
    </div>
  );
};
