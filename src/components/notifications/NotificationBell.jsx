import { useEffect, useId, useRef, useState } from "react";
import { useNotifications } from "../../hooks/useNotifications.js";
import { formatWhen } from "../../utils/feed.js";
import { badgeLabel, describeNotification, notificationIcon } from "../../utils/notifications.js";
import "./NotificationBell.css";

/**
 * The bell in the header for signed-in members. Opening the panel does not mark anything read:
 * clicking a notification marks that one read and opens its thread, and "Mark all as read" clears the
 * rest. `onOpenThread(threadId)` takes the member to the Feed; `onOpenLineup(matchId)` to the lineup
 * of a match.
 */
export const NotificationBell = ({ onOpenThread, onOpenLineup }) => {
  const { items, unreadCount, refresh, markRead, markAllRead } = useNotifications(true);
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const panelId = useId();
  const badge = badgeLabel(unreadCount);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    if (!open) refresh();
    setOpen((value) => !value);
  };

  const openItem = (item) => {
    setOpen(false);
    if (!item.read_at) markRead(item.id);
    if (item.kind === "lineup") onOpenLineup?.(item.match_id);
    else onOpenThread(item.thread_id);
  };

  return (
    <div className="notif" ref={rootRef}>
      <button
        type="button"
        className="notif__bell"
        onClick={toggle}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
      >
        <span aria-hidden="true">🔔</span>
        {badge ? <span className="notif__badge">{badge}</span> : null}
      </button>

      {open ? (
        <div className="notif__panel" id={panelId} role="region" aria-label="Notifications">
          <div className="notif__head">
            <strong>Notifications</strong>
            <button type="button" className="notif__link" onClick={markAllRead} disabled={unreadCount === 0}>
              Mark all as read
            </button>
          </div>
          {items.length === 0 ? (
            <p className="notif__empty">Nothing yet. You will see tags, replies, reactions and new lineups here.</p>
          ) : (
            <ul className="notif__list">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`notif__item${item.read_at ? "" : " notif__item--unread"}`}
                    onClick={() => openItem(item)}
                  >
                    <span className="notif__icon" aria-hidden="true">
                      {notificationIcon(item.kind)}
                    </span>
                    <span className="notif__text">
                      <span>{describeNotification(item)}</span>
                      <span className="notif__when">{formatWhen(item.created_at)}</span>
                    </span>
                    {item.read_at ? null : <span className="notif__dot" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
};
