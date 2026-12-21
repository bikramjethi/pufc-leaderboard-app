import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMyPlayer } from "../../services/supabase/auth";
import { fetchMessagesForThreads, fetchMyPins, fetchThreads, pinThread, unpinThread } from "../../services/supabase/feed";
import { groupMessagesByThread, hasNewActivity, partitionThreads } from "../../utils/feed.js";
import { loadCollapsed, saveCollapsed, toggleCollapsed } from "../../utils/feed-collapsed.js";
import { loadSeen, markSeen } from "../../utils/feed-seen.js";
import { NewThreadButton, RefreshButton } from "./FeedButtons.jsx";
import { NewThreadForm } from "./NewThreadForm.jsx";
import { ThreadCard } from "./ThreadCard.jsx";
import "./Feed.css";

const REFRESH_MS = 45000;
const NO_MESSAGES = [];

/**
 * The Feed tab: text-only threads, every one shown expanded (messages and reply box inline) unless
 * the visitor collapsed it on this device. Everyone can read; signed-in members start threads, reply
 * and react; admins and editors also pin announcements and moderate. Props: userId (the login, or
 * null), isStaff.
 */
export const Feed = ({ userId = null, isStaff = false }) => {
  const [playerId, setPlayerId] = useState(null);
  const [threads, setThreads] = useState([]);
  const [messages, setMessages] = useState(() => new Map());
  const [pins, setPins] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [composing, setComposing] = useState(false);
  const [collapsed, setCollapsed] = useState(() => loadCollapsed());
  // NEW badges compare against what was seen when the page opened (or at the last own action), while
  // seenRef records everything shown since, so a reload does not bring the badges back.
  const [badgeSeen, setBadgeSeen] = useState(() => loadSeen());
  const seenRef = useRef(badgeSeen);
  const latestLoad = useRef(0);
  const canPost = Boolean(playerId) || isStaff;

  const load = useCallback(async (silent = false) => {
    const ticket = ++latestLoad.current;
    if (!silent) setLoading(true);
    try {
      const rows = await fetchThreads();
      const grouped = groupMessagesByThread(await fetchMessagesForThreads(rows.map((row) => row.id)));
      if (ticket !== latestLoad.current) return null; // a newer load is already on its way
      setThreads(rows);
      setMessages(grouped);
      if (!silent) setError("");
      return rows;
    } catch (e) {
      if (!silent) setError(e?.message || "Could not load the feed.");
      return null;
    } finally {
      if (ticket === latestLoad.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load(true);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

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

  /** A thread counts as seen once its expanded card has been shown. */
  const markShownSeen = useCallback(
    (rows) =>
      rows.forEach((thread) => {
        if (!collapsed.has(thread.id)) seenRef.current = markSeen(seenRef.current, thread.id, thread.last_activity_at);
      }),
    [collapsed]
  );

  useEffect(() => markShownSeen(threads), [threads, markShownSeen]);

  const { mine, announcements, rest } = useMemo(() => partitionThreads(threads, pins), [threads, pins]);

  const toggleCard = (id) =>
    setCollapsed((current) => {
      const next = toggleCollapsed(current, id);
      saveCollapsed(next);
      return next;
    });

  /** After the visitor's own change: reload and clear the NEW badges of what they have been looking at. */
  const reloadAfterAction = async () => {
    const rows = await load(true);
    if (rows) markShownSeen(rows);
    setBadgeSeen(seenRef.current);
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

  const renderSection = (title, rows, hint) =>
    rows.length === 0 ? null : (
      <section className="feed__section" key={title}>
        <h4 className="feed__section-title">{title}</h4>
        {hint ? <p className="feed__muted">{hint}</p> : null}
        <ul className="feed__list">
          {rows.map((thread) => (
            <ThreadCard
              key={thread.id}
              thread={thread}
              messages={messages.get(thread.id) ?? NO_MESSAGES}
              userId={userId}
              playerId={playerId}
              isStaff={isStaff}
              isNew={hasNewActivity(thread, badgeSeen.seen, badgeSeen.firstVisit)}
              collapsed={collapsed.has(thread.id)}
              onToggleCollapsed={() => toggleCard(thread.id)}
              pinnedByMe={pins.has(thread.id)}
              canPin={Boolean(playerId)}
              onTogglePin={togglePin}
              onReload={reloadAfterAction}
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
        <RefreshButton onClick={() => load()} loading={loading} />
        {canPost ? <NewThreadButton open={composing} onClick={() => setComposing((value) => !value)} /> : null}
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
            await reloadAfterAction();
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
