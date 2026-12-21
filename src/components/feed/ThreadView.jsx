import { useCallback, useEffect, useState } from "react";
import {
  deleteMessage,
  deleteThread,
  editMessage,
  fetchMessages,
  postMessage,
  setMessageHidden,
  setThreadFlags,
  toggleReaction,
} from "../../services/supabase/feed";
import { FEED_BODY_MAX, authorName, formatWhen, validateMessage } from "../../utils/feed.js";
import { FeedAvatar } from "./FeedAvatar.jsx";
import { BackButton, RefreshButton } from "./FeedButtons.jsx";
import { FeedMessage } from "./FeedMessage.jsx";

const REFRESH_MS = 30000;

/**
 * One thread: its messages, a reply box, and the moderation buttons for staff. `thread` is the row
 * from the list; changes to its flags are reported with onChanged(patch). onBack receives the time
 * of the newest message seen so the list can stop marking the thread as new.
 */
export const ThreadView = ({ thread, userId, playerId, isStaff, onBack, onChanged, onDeleted }) => {
  const [meta, setMeta] = useState(thread);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const canPost = Boolean(playerId) || isStaff;
  const canReply = canPost && (!meta.locked || isStaff);
  // An author can delete their thread only while nobody else has replied (the database checks too).
  const canDeleteThread =
    isStaff || (Boolean(userId) && meta.author_user_id === userId && messages.every((m) => m.author_user_id === userId));

  const load = useCallback(
    async (silent = false) => {
      try {
        setMessages(await fetchMessages(thread.id));
        if (!silent) setError("");
      } catch (e) {
        if (!silent) setError(e?.message || "Could not load the thread.");
      } finally {
        setLoading(false);
      }
    },
    [thread.id]
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load(true);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  /** Runs a database change, shows its error if refused, refreshes the messages. Returns true on success. */
  const run = async (action) => {
    setError("");
    try {
      await action();
      await load(true);
      return true;
    } catch (e) {
      setError(e?.message || "That did not work.");
      return false;
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    const problem = validateMessage(reply);
    if (problem) return setError(problem);
    setBusy(true);
    if (await run(() => postMessage(thread.id, reply))) setReply("");
    setBusy(false);
    return undefined;
  };

  const changeFlags = async (flags) => {
    if (await run(() => setThreadFlags(thread.id, flags))) {
      setMeta((prev) => ({ ...prev, ...flags }));
      onChanged(flags);
    }
  };

  const removeThread = async () => {
    if (!window.confirm("Delete this whole thread and its messages?")) return;
    try {
      await deleteThread(thread.id);
      onDeleted();
    } catch (e) {
      setError(e?.message || "Could not delete the thread.");
    }
  };

  const newest = messages.length ? messages[messages.length - 1].created_at : meta.last_activity_at;

  return (
    <div className="feed__thread">
      <div className="feed__thread-top">
        <BackButton onClick={() => onBack(newest)}>All threads</BackButton>
        <RefreshButton onClick={() => load()} loading={loading} />
      </div>

      <h3 className="feed__thread-title">
        {meta.pinned ? "📌 " : ""}
        {meta.locked ? "🔒 " : ""}
        {meta.title}
      </h3>
      <div className="feed__started">
        <FeedAvatar row={meta} size={32} />
        <span className="feed__muted">
          Started by <strong>{authorName(meta)}</strong> · {formatWhen(meta.created_at)}
          {meta.hidden ? " · hidden from members" : ""}
        </span>
      </div>

      {isStaff || canDeleteThread ? (
        <div className="feed__mod">
          {isStaff ? (
            <>
              <button className="feed__btn feed__btn--ghost" onClick={() => changeFlags({ pinned: !meta.pinned })}>
                {meta.pinned ? "Unpin announcement" : "Pin as announcement"}
              </button>
              <button className="feed__btn feed__btn--ghost" onClick={() => changeFlags({ locked: !meta.locked })}>
                {meta.locked ? "Unlock" : "Lock"}
              </button>
              <button className="feed__btn feed__btn--ghost" onClick={() => changeFlags({ hidden: !meta.hidden })}>
                {meta.hidden ? "Show thread" : "Hide thread"}
              </button>
            </>
          ) : null}
          {canDeleteThread ? (
            <button className="feed__btn feed__btn--ghost" onClick={removeThread}>Delete thread</button>
          ) : null}
        </div>
      ) : null}

      {error ? <div className="error-message">{error}</div> : null}
      {loading ? <p className="feed__muted">Loading...</p> : null}

      <ul className="feed__messages">
        {messages.map((message) => (
          <FeedMessage
            key={message.id}
            message={message}
            mine={Boolean(userId) && message.author_user_id === userId}
            isStaff={isStaff}
            playerId={playerId}
            onReact={(emoji, active) => run(() => toggleReaction({ messageId: message.id, playerId, emoji, active }))}
            onEdit={(body) => run(() => editMessage(message.id, body))}
            onDelete={() => {
              if (window.confirm("Delete this message?")) run(() => deleteMessage(message.id));
            }}
            onToggleHidden={() => run(() => setMessageHidden(message.id, !message.hidden))}
          />
        ))}
      </ul>

      {canReply ? (
        <form className="feed__form" onSubmit={sendReply}>
          <textarea
            rows={2}
            value={reply}
            maxLength={FEED_BODY_MAX}
            placeholder="Write a reply. Text only."
            onChange={(e) => setReply(e.target.value)}
            aria-label="Reply"
          />
          <div className="feed__form-row">
            <span className="feed__counter">{reply.length}/{FEED_BODY_MAX}</span>
            <button type="submit" className="feed__btn feed__btn--primary" disabled={busy}>
              {busy ? "Posting..." : "Reply"}
            </button>
          </div>
        </form>
      ) : (
        <p className="feed__muted">
          {meta.locked ? "🔒 This thread is locked." : canPost ? "" : "Log in as a member to reply."}
        </p>
      )}
    </div>
  );
};
