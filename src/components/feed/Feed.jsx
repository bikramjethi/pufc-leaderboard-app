import { useCallback, useEffect, useMemo, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchMyPins, fetchThreads, pinThread, unpinThread } from "../../services/supabase/feed";
import { authorName, formatWhen, hasNewActivity, partitionThreads } from "../../utils/feed.js";
import { loadSeen, markSeen } from "../../utils/feed-seen.js";
import { FeedAvatar } from "./FeedAvatar.jsx";
import { NewThreadForm } from "./NewThreadForm.jsx";
import { ThreadView } from "./ThreadView.jsx";
import "./Feed.css";

const REFRESH_MS = 45000;

const ThreadRow = ({ thread, isNew, pinnedByMe, canPin, onOpen, onTogglePin }) => (
  <li className={`feed__row${isNew ? " feed__row--new" : ""}${thread.hidden ? " feed__row--hidden" : ""}`}>
    <button className="feed__row-main" onClick={() => onOpen(thread)}>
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
          Started by <strong>{authorName(thread)}</strong> · {thread.messageCount} message
          {thread.messageCount === 1 ? "" : "s"} · active {formatWhen(thread.last_activity_at)}
        </span>
      </span>
    </button>
    {canPin ? (
      <button
        className={`feed__pin${pinnedByMe ? " feed__pin--on" : ""}`}
        onClick={() => onTogglePin(thread)}
        aria-pressed={pinnedByMe}
        title={pinnedByMe ? "Unpin (only you see your pins)" : "Pin for me (only you see your pins)"}
        aria-label={pinnedByMe ? "Unpin this thread" : "Pin this thread for me"}
      >
        {pinnedByMe ? "📍" : "📌"}
      </button>
    ) : null}
  </li>
);

/**
 * The Feed tab: text-only threads. Everyone can read; signed-in members start threads, reply and
 * react; admins and editors also pin announcements and moderate. Props: userId (the login, or
 * null), isStaff.
 */
export const Feed = ({ userId = null, isStaff = false }) => {
  const [playerId, setPlayerId] = useState(null);
  const [threads, setThreads] = useState([]);
  const [pins, setPins] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null); // the thread being read
  const [composing, setComposing] = useState(false);
  const [seen, setSeen] = useState(() => loadSeen());
  const canPost = Boolean(playerId) || isStaff;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setThreads(await fetchThreads());
      if (!silent) setError("");
    } catch (e) {
      if (!silent) setError(e?.message || "Could not load the feed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden && !open) load(true);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, open]);

  useEffect(() => {
    let cancelled = false;
    setPlayerId(null);
    setPins(new Set());
    if (!userId) return undefined;
    getMyPlayer(userId)
      .then(async (me) => {
        if (cancelled || !me) return;
        setPlayerId(me.playerId);
        const mine = await fetchMyPins(me.playerId).catch(() => new Set());
        if (!cancelled) setPins(mine);
      })
      .catch(() => {}); // a login without a player can still read (and staff can post)
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const { mine, announcements, rest } = useMemo(() => partitionThreads(threads, pins), [threads, pins]);

  const openThread = (thread) => {
    setSeen((state) => markSeen(state, thread.id, thread.last_activity_at));
    setOpen(thread);
  };

  const closeThread = (latestSeen) => {
    if (open && latestSeen) setSeen((state) => markSeen(state, open.id, latestSeen));
    setOpen(null);
    load();
  };

  const togglePin = async (thread) => {
    const pinned = pins.has(thread.id);
    try {
      if (pinned) await unpinThread(playerId, thread.id);
      else await pinThread(playerId, thread.id);
      setPins((prev) => {
        const next = new Set(prev);
        if (pinned) next.delete(thread.id);
        else next.add(thread.id);
        return next;
      });
      setError("");
    } catch (e) {
      setError(e?.message || "Could not change the pin.");
    }
  };

  if (open) {
    return (
      <div className="feed">
        <ThreadView
          thread={open}
          userId={userId}
          playerId={playerId}
          isStaff={isStaff}
          onBack={closeThread}
          onChanged={(patch) => setOpen((prev) => ({ ...prev, ...patch }))}
          onDeleted={() => closeThread(null)}
        />
      </div>
    );
  }

  const renderSection = (title, rows, hint) =>
    rows.length === 0 ? null : (
      <section className="feed__section" key={title}>
        <h4 className="feed__section-title">{title}</h4>
        {hint ? <p className="feed__muted">{hint}</p> : null}
        <ul className="feed__list">
          {rows.map((thread) => (
            <ThreadRow
              key={thread.id}
              thread={thread}
              isNew={hasNewActivity(thread, seen.seen, seen.firstVisit)}
              pinnedByMe={pins.has(thread.id)}
              canPin={Boolean(playerId)}
              onOpen={openThread}
              onTogglePin={togglePin}
            />
          ))}
        </ul>
      </section>
    );

  return (
    <div className="feed">
      <div className="feed__toolbar">
        <p className="feed__muted feed__intro">
          Chat about the games, the table, anything PUFC. Text only, keep it friendly.
        </p>
        <button className="btn btn-secondary" onClick={() => load()} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
        {canPost ? (
          <button className="btn btn-primary" onClick={() => setComposing((value) => !value)}>
            {composing ? "Close" : "➕ New thread"}
          </button>
        ) : null}
      </div>
      {!canPost ? (
        <p className="feed__muted">
          {userId ? "Your login is not linked to a player, so you can read but not post." : "Log in as a member to start threads and reply."}
        </p>
      ) : null}

      {composing ? (
        <NewThreadForm
          onCancel={() => setComposing(false)}
          onCreated={async () => {
            setComposing(false);
            await load();
          }}
        />
      ) : null}

      {error ? <div className="error-message">{error}</div> : null}
      {!loading && !error && threads.length === 0 ? <p className="feed__muted">No threads yet. Start the first one!</p> : null}

      {renderSection("📍 Pinned for me", mine, "Only you can see these.")}
      {renderSection("📌 Announcements", announcements)}
      {renderSection("Threads", rest)}
    </div>
  );
};
