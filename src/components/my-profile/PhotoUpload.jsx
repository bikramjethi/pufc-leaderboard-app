import { useRef, useState } from "react";
import { getPlayerPhotoUrl, removeMemberPhoto, uploadMemberPhoto } from "../../services/supabase/data";
import { getPlayerImage } from "../../utils/playerImages";
import { resizeToJpeg } from "../../utils/image-resize.js";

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
      onChange(await uploadMemberPhoto(playerId, blob));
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
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? "Working..." : photo ? "Change photo" : "Upload photo"}
          </button>
          {photo ? (
            <button type="button" className="btn" disabled={busy} onClick={handleRemove}>
              Remove photo
            </button>
          ) : null}
        </div>
        {error ? <div className="error-message">{error}</div> : null}
      </div>
    </section>
  );
};
