import { useRef, useState } from "react";
import { getPlayerPhotoUrl, removeMemberPhoto, uploadMemberPhoto } from "../../services/supabase/data";
import { setPlayerPhoto } from "../../services/playerPhotosStore.js";
import { getPlayerImage } from "../../utils/playerImages";
import { resizeToJpeg } from "../../utils/image-resize.js";

const Icon = ({ children }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/**
 * Profile photo: pick an image, it is cropped square and shrunk in the browser, then stored as the
 * member's own file. Upload and remove act at once (they are not part of the Save button).
 * `photo` is { path, version } or null; `onChange` gets the new value.
 */
export const PhotoUpload = ({ playerId, playerName, photo, onChange }) => {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the same file be chosen again
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const blob = await resizeToJpeg(file);
      const uploaded = await uploadMemberPhoto(playerId, blob);
      setPlayerPhoto(playerName, uploaded); // the other tabs show it without a reload
      onChange(uploaded);
    } catch (e) {
      setError(e?.message || "Could not upload the photo.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    setError("");
    try {
      await removeMemberPhoto(playerId);
      setPlayerPhoto(playerName, null);
      onChange(null);
    } catch (e) {
      setError(e?.message || "Could not remove the photo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="my-profile__photo">
      <img
        className="my-profile__photo-img"
        src={getPlayerPhotoUrl(photo) || getPlayerImage(playerName)}
        alt={photo ? "Your profile photo" : "Default player picture"}
      />
      <div className="my-profile__photo-actions">
        <h3>Profile photo</h3>
        <p className="my-profile__hint">
          Shows on your card for everyone. Any image works; it is cropped square and shrunk for you.
        </p>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={handleFile} />
        <div className="my-profile__photo-buttons">
          <button
            type="button"
            className="my-profile__btn my-profile__btn--primary"
            disabled={busy}
            aria-busy={busy}
            onClick={() => inputRef.current?.click()}
          >
            <Icon>
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </Icon>
            {busy ? "Working..." : photo ? "Change photo" : "Upload photo"}
          </button>
          {photo ? (
            <button type="button" className="my-profile__btn my-profile__btn--ghost" disabled={busy} onClick={handleRemove}>
              <Icon>
                <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
              </Icon>
              Remove photo
            </button>
          ) : null}
        </div>
        {error ? <div className="error-message">{error}</div> : null}
      </div>
    </section>
  );
};
