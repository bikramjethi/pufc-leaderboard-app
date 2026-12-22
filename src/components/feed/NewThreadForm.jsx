import { useState } from "react";
import { startThread } from "../../services/supabase/feed";
import { MentionTextarea } from "./MentionTextarea.jsx";
import { FEED_BODY_MAX, FEED_TITLE_MAX, validateThread } from "../../utils/feed.js";

/** Title plus opening message. Calls onCreated(threadId) once the database accepted it. */
export const NewThreadForm = ({ taggable, onCreated, onCancel }) => {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    const problem = validateThread({ title, body });
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const id = await startThread({ title: title.trim(), body: body.trim() });
      onCreated(id);
    } catch (e) {
      setError(e?.message || "Could not start the thread.");
      setBusy(false);
    }
    return undefined;
  };

  return (
    <form className="feed__form" onSubmit={submit}>
      <input
        type="text"
        value={title}
        maxLength={FEED_TITLE_MAX}
        placeholder="Thread title"
        onChange={(e) => setTitle(e.target.value)}
        aria-label="Thread title"
        autoFocus
      />
      <MentionTextarea
        rows={3}
        value={body}
        maxLength={FEED_BODY_MAX}
        placeholder="What do you want to say? Text only. Type @ to tag a member."
        onChange={setBody}
        taggable={taggable}
        aria-label="Opening message"
      />
      <div className="feed__form-row">
        <span className="feed__counter">{body.length}/{FEED_BODY_MAX}</span>
        <button type="button" className="feed__btn feed__btn--ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="feed__btn feed__btn--primary" disabled={busy}>
          {busy ? "Posting..." : "Start thread"}
        </button>
      </div>
      {error ? <div className="error-message">{error}</div> : null}
    </form>
  );
};
