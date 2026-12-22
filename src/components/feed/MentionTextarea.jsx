import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MAX_TAGS, activeMentionQuery, countTags, insertMention, scanMentions, suggestPlayers } from "../../utils/feed-mentions.js";

/**
 * A textarea where typing "@" offers the members who can be tagged. `taggable` is
 * [{ player_id, player_name }] (empty for visitors and until loaded: it then behaves like a plain
 * textarea). Up/Down move, Enter or Tab pick, Esc closes. Props not listed go to the textarea.
 */
export const MentionTextarea = ({ value, onChange, taggable = [], ...textareaProps }) => {
  const ref = useRef(null);
  const pendingCaret = useRef(null);
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [index, setIndex] = useState(0);
  const [dismissedAt, setDismissedAt] = useState(null);

  const active = useMemo(() => activeMentionQuery(value, caret), [value, caret]);
  const tagged = useMemo(() => new Set(scanMentions(value, taggable).map(({ player }) => player.player_id)), [value, taggable]);
  const full = countTags(value, taggable) >= MAX_TAGS;
  const suggestions = useMemo(
    () => (active && !full ? suggestPlayers(taggable.filter((player) => !tagged.has(player.player_id)), active.query) : []),
    [active, full, taggable, tagged]
  );
  const open = suggestions.length > 0 && dismissedAt !== active?.start;
  const showFullHint = Boolean(active) && full && taggable.length > 0 && dismissedAt !== active?.start;

  useEffect(() => setIndex(0), [active?.query, active?.start]);

  // Puts the caret after an inserted name once React has written the new text into the textarea.
  useEffect(() => {
    if (pendingCaret.current === null || !ref.current) return;
    ref.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value]);

  const pick = (player) => {
    const el = ref.current;
    const result = insertMention(value, active.start, el?.selectionStart ?? caret, player.player_name);
    pendingCaret.current = result.caret;
    setCaret(result.caret);
    onChange(result.text);
    el?.focus();
  };

  const onKeyDown = (event) => {
    if (!open) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setIndex((current) => (current + step + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      pick(suggestions[index] ?? suggestions[0]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDismissedAt(active.start);
    }
  };

  return (
    <div className="mention-box">
      <textarea
        {...textareaProps}
        ref={ref}
        value={value}
        role={open ? "combobox" : undefined}
        aria-expanded={open || undefined}
        aria-controls={open ? listId : undefined}
        aria-autocomplete={open ? "list" : undefined}
        onChange={(event) => {
          setCaret(event.target.selectionStart);
          setDismissedAt(null);
          onChange(event.target.value);
        }}
        onSelect={(event) => setCaret(event.target.selectionStart)}
        onKeyDown={onKeyDown}
        onBlur={() => setDismissedAt(active?.start ?? null)}
      />
      {open ? (
        <ul className="mention-box__list" id={listId} role="listbox" aria-label="Members you can tag">
          {suggestions.map((player, position) => (
            <li
              key={player.player_id}
              role="option"
              aria-selected={position === index}
              className={`mention-box__option${position === index ? " mention-box__option--on" : ""}`}
              // mousedown (not click) so the textarea keeps focus and the caret position
              onMouseDown={(event) => {
                event.preventDefault();
                pick(player);
              }}
              onMouseEnter={() => setIndex(position)}
            >
              @{player.player_name}
            </li>
          ))}
        </ul>
      ) : null}
      {showFullHint ? <div className="mention-box__hint">You can tag up to {MAX_TAGS} people in one message.</div> : null}
    </div>
  );
};
