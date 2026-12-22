import { useState } from "react";
import { FeedAvatar } from "./FeedAvatar.jsx";
import { MentionTextarea } from "./MentionTextarea.jsx";
import { MessageBody } from "./MessageBody.jsx";
import { FEED_BODY_MAX, FEED_REACTIONS, authorName, formatWhen, groupReactions, validateMessage } from "../../utils/feed.js";

/**
 * One message: text, reactions, and the actions the viewer may use. The database decides what is
 * actually allowed; the buttons here only hide what would be refused.
 */
export const FeedMessage = ({ message, mine, isStaff, playerId, taggable, onReact, onEdit, onDelete, onToggleHidden }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.body);
  const [problem, setProblem] = useState("");
  const [picking, setPicking] = useState(false);
  const reactions = groupReactions(message.feed_reactions, playerId);

  const saveEdit = async () => {
    const found = validateMessage(draft);
    if (found) return setProblem(found);
    setProblem("");
    const done = await onEdit(draft);
    if (done) setEditing(false);
    return undefined;
  };

  return (
    <li className={`feed__message${message.hidden ? " feed__message--hidden" : ""}${mine ? " feed__message--mine" : ""}`}>
      <FeedAvatar row={message} size={36} />
      <div className="feed__message-main">
      <div className="feed__message-head">
        <strong>{authorName(message)}</strong>
        <span className="feed__muted">
          {formatWhen(message.created_at)}
          {message.edited_at ? " (edited)" : ""}
          {message.hidden ? " · hidden from members" : ""}
        </span>
      </div>

      {editing ? (
        <div className="feed__edit">
          <MentionTextarea rows={3} value={draft} maxLength={FEED_BODY_MAX} onChange={setDraft} taggable={taggable} aria-label="Edit message" />
          {problem ? <div className="error-message">{problem}</div> : null}
          <div className="feed__form-row">
            <button className="feed__btn feed__btn--ghost" onClick={() => setEditing(false)}>Cancel</button>
            <button className="feed__btn feed__btn--primary" onClick={saveEdit}>Save</button>
          </div>
        </div>
      ) : (
        <MessageBody body={message.body} mentions={message.feed_mentions} />
      )}

      <div className="feed__message-foot">
        {reactions.map(({ emoji, count, mine: reacted }) => (
          <button
            key={emoji}
            className={`feed__reaction${reacted ? " feed__reaction--on" : ""}`}
            onClick={() => playerId && onReact(emoji, reacted)}
            disabled={!playerId}
            aria-pressed={reacted}
            aria-label={`${emoji} ${count}`}
          >
            {emoji} {count}
          </button>
        ))}
        {playerId ? (
          <span className="feed__picker">
            <button className="feed__reaction" onClick={() => setPicking((open) => !open)} aria-label="Add a reaction">
              ☺ +
            </button>
            {picking
              ? FEED_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    className="feed__reaction"
                    onClick={() => {
                      setPicking(false);
                      onReact(emoji, reactions.some((r) => r.emoji === emoji && r.mine));
                    }}
                  >
                    {emoji}
                  </button>
                ))
              : null}
          </span>
        ) : null}
        <span className="feed__spacer" />
        {mine && !editing ? (
          <button className="feed__link" onClick={() => { setDraft(message.body); setEditing(true); }}>Edit</button>
        ) : null}
        {mine || isStaff ? (
          <button className="feed__link" onClick={onDelete}>Delete</button>
        ) : null}
        {isStaff ? (
          <button className="feed__link" onClick={onToggleHidden}>{message.hidden ? "Show" : "Hide"}</button>
        ) : null}
      </div>
      </div>
    </li>
  );
};
