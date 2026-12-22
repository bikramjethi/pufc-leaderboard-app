import { useState } from "react";
import {
  deleteMessage,
  deleteThread,
  editMessage,
  postMessage,
  setMessageHidden,
  setThreadFlags,
  toggleReaction,
} from "../../services/supabase/feed";
import { FEED_BODY_MAX, authorName, formatWhen, validateMessage, visibleMessages } from "../../utils/feed.js";
import { FeedAvatar } from "./FeedAvatar.jsx";
import { FeedMessage } from "./FeedMessage.jsx";
import { MentionTextarea } from "./MentionTextarea.jsx";

/**
 * One thread as a card: header (always), and when expanded its messages, moderation buttons and a
 * reply box. It has no data loading of its own; the Feed passes `messages` and `onReload` (called
 * after every change so the Feed refreshes threads and messages together).
 */
export const ThreadCard = ({
  thread,
  messages,
  userId,
  playerId,
  isStaff,
  taggable,
  isNew,
  highlighted,
  collapsed,
  onToggleCollapsed,
  pinnedByMe,
  canPin,
  onTogglePin,
  onReload,
}) => {
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const canPost = Boolean(playerId) || isStaff;
  const canReply = canPost && (!thread.locked || isStaff);
  // An author can delete their thread only while nobody else has replied (the database checks too).
  const canDeleteThread =
    isStaff || (Boolean(userId) && thread.author_user_id === userId && messages.every((m) => m.author_user_id === userId));
  const { shown, earlier } = visibleMessages(messages, showAll);
  const count = thread.messageCount;

  /** Runs a database change, shows its error if refused, then reloads. Returns true on success. */
  const run = async (action) => {
    setError("");
    try {
      await action();
      await onReload();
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

  const removeThread = () => {
    if (window.confirm("Delete this whole thread and its messages?")) run(() => deleteThread(thread.id));
  };

  const cardClass = `feed__card${isNew ? " feed__card--new" : ""}${thread.hidden ? " feed__card--hidden" : ""}${
    highlighted ? " feed__card--focus" : ""
  }`;

  return (
    <li className={cardClass} id={`feed-thread-${thread.id}`}>
      <div className="feed__card-head">
        <button
          type="button"
          className="feed__card-toggle"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? "Expand" : "Collapse"} thread: ${thread.title}`}
        >
          <FeedAvatar row={thread} size={40} />
          <span className="feed__row-text">
            <span className="feed__row-title">
              {thread.pinned ? "📌 " : ""}
              {thread.locked ? "🔒 " : ""}
              {thread.title}
              {isNew ? <span className="feed__new">NEW</span> : null}
              {thread.hidden ? <span className="feed__tag">hidden</span> : null}
            </span>
            <span className="feed__muted">
              Started by <strong>{authorName(thread)}</strong> · {formatWhen(thread.created_at)} · {count} message
              {count === 1 ? "" : "s"} · active {formatWhen(thread.last_activity_at)}
            </span>
          </span>
          <span className={`feed__chevron${collapsed ? "" : " feed__chevron--open"}`} aria-hidden="true">
            ▾
          </span>
        </button>
        {canPin ? (
          <button
            type="button"
            className={`feed__pin${pinnedByMe ? " feed__pin--on" : ""}`}
            onClick={() => onTogglePin(thread)}
            aria-pressed={pinnedByMe}
            title={pinnedByMe ? "Unpin (only you see your pins)" : "Pin for me (only you see your pins)"}
            aria-label={pinnedByMe ? "Unpin this thread" : "Pin this thread for me"}
          >
            {pinnedByMe ? "📍" : "📌"}
          </button>
        ) : null}
      </div>

      {collapsed ? null : (
        <div className="feed__card-body">
          {isStaff || canDeleteThread ? (
            <div className="feed__mod">
              {isStaff ? (
                <>
                  <button className="feed__btn feed__btn--ghost" onClick={() => run(() => setThreadFlags(thread.id, { pinned: !thread.pinned }))}>
                    {thread.pinned ? "Unpin announcement" : "Pin as announcement"}
                  </button>
                  <button className="feed__btn feed__btn--ghost" onClick={() => run(() => setThreadFlags(thread.id, { locked: !thread.locked }))}>
                    {thread.locked ? "Unlock" : "Lock"}
                  </button>
                  <button className="feed__btn feed__btn--ghost" onClick={() => run(() => setThreadFlags(thread.id, { hidden: !thread.hidden }))}>
                    {thread.hidden ? "Show thread" : "Hide thread"}
                  </button>
                </>
              ) : null}
              {canDeleteThread ? (
                <button className="feed__btn feed__btn--ghost" onClick={removeThread}>Delete thread</button>
              ) : null}
            </div>
          ) : null}

          {error ? <div className="error-message">{error}</div> : null}

          {earlier > 0 ? (
            <button type="button" className="feed__link" onClick={() => setShowAll(true)}>
              Show {earlier} earlier message{earlier === 1 ? "" : "s"}
            </button>
          ) : null}

          <ul className="feed__messages">
            {shown.map((message) => (
              <FeedMessage
                key={message.id}
                message={message}
                mine={Boolean(userId) && message.author_user_id === userId}
                isStaff={isStaff}
                playerId={playerId}
                taggable={taggable}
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
              <MentionTextarea
                rows={2}
                value={reply}
                maxLength={FEED_BODY_MAX}
                placeholder="Write a reply. Text only. Type @ to tag a member."
                onChange={setReply}
                taggable={taggable}
                aria-label={`Reply to ${thread.title}`}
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
              {thread.locked ? "🔒 This thread is locked." : canPost ? "" : "Log in as a member to reply."}
            </p>
          )}
        </div>
      )}
    </li>
  );
};
