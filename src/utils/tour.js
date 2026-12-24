/**
 * The guided tour for logged-in members. Each step opens a tab and points at one element marked
 * `data-tour="<anchor>"` in the page. The helpers here are pure (no DOM, no storage) so they can be
 * tested on their own; the hook and component do the rest.
 */

export const TOUR_SNOOZE_MS = 5 * 24 * 60 * 60 * 1000; // "Skip tour" hides the tour for five days

/**
 * `tabId` is the tab to open first (null = stay put); `anchor` is the data-tour value to highlight.
 * `activate` (optional) is a data-tour value for a tab button inside the page that is clicked first
 * (if it is not already selected), so a step can show one specific view of a tab.
 */
export const TOUR_STEPS = [
  {
    id: "greeting",
    tabId: null,
    anchor: "greeting",
    title: "Your card",
    text: "Tap your name here any time to open your own card: your stats and what has changed since your last visit.",
  },
  {
    id: "leaderboard",
    tabId: "leaderboard",
    anchor: "content",
    title: "Leaderboard",
    text: "See everyone's scores for the season. Pick a season at the top, tap a player's name for their full profile and tick two players to compare them. Your own row is highlighted.",
  },
  {
    id: "outstanding-scoring",
    tabId: "outstanding-scoring",
    anchor: "osp-slider",
    title: "Outstanding scoring",
    text: "See who has scored a lot in a single game. Drag this slider to set the minimum number of goals, for example 6 or more, and the list updates.",
  },
  {
    id: "feed",
    tabId: "feed",
    anchor: "feed-toolbar",
    title: "Feed",
    text: "Chat about the games with the group. Start a new thread here, then open a thread to reply, react and tag teammates with @.",
  },
  {
    id: "player-cards",
    tabId: "player-cards",
    anchor: "player-cards-toolbar",
    title: "Profile Cards",
    text: "Everyone's profile card. Search by name or nickname, sort the cards and tap a badge marked › to see every win behind it.",
  },
  {
    id: "fifa-cards",
    tabId: "fifa-cards",
    anchor: "fifa-toolbar",
    title: "FIFA Cards",
    text: "FIFA-style cards built from your teammates' ratings. Sort A to Z, by overall or by any stat. A card appears once 3 teammates have rated a player.",
  },
  {
    id: "rate-teammates",
    tabId: "rate-teammates",
    anchor: "rate-picker",
    title: "Rate Teammates",
    text: "Tap a teammate's name, rate their six stats out of 99 and save. Others only ever see the averages, never your individual ratings.",
  },
  {
    id: "my-profile",
    tabId: "my-profile",
    anchor: "profile-completion",
    title: "My Profile",
    text: "Answer the questions and add your own photo. Reach 100% for the Profile complete badge and a gold frame on your card.",
  },
  {
    id: "badge-library",
    tabId: "badge-library",
    anchor: "content",
    title: "Badge Library",
    text: "Every badge in the app, how to earn it and how close you are.",
  },
  {
    id: "scorers-chart",
    tabId: "scorers-chart",
    activate: "scorers-view-season-week",
    anchor: "scorers-chart-panel",
    title: "Scorers chart: by season week",
    text: "This view charts how each top scorer's goals build up week by week through the season, so you can see who is pulling ahead. Tap a name in the legend to hide or show a player.",
  },
  {
    id: "scorers-efficiency",
    tabId: "scorers-chart",
    activate: "scorers-view-efficiency",
    anchor: "scorers-chart-panel",
    title: "Scorers chart: efficiency snapshot",
    text: "One dot per player: goals against matches played. The higher and further left a dot, the more goals per game. Tap a dot to see the exact goals per match.",
  },
  {
    id: "insights",
    tabId: "insights",
    anchor: "content",
    title: "Insights",
    text: "Season insights and trivia: attendance, goals, full houses and more.",
  },
  {
    id: "weekly-tracker",
    tabId: "weekly-tracker",
    anchor: "content",
    title: "Weekly Tracker",
    text: "Every match, week by week: the teams, the score and who played. That's the tour. Replay it any time from My Profile.",
  },
];

/** The steps this member can actually open (a tab that is off or closed to them is left out). */
export const availableSteps = (steps, isTabAvailable) =>
  steps.filter((step) => step.tabId === null || isTabAvailable(step.tabId));

/** Where a member's tour progress is kept (one entry per login, on this browser). */
export const tourStorageKey = (userId) => `pufc-tour:${userId}`;

export const DONE_STATE = { status: "done", until: 0 };
export const snoozedState = (now) => ({ status: "snoozed", until: now + TOUR_SNOOZE_MS });

/** The saved value (anything, even garbage) as { status: "done" | "snoozed" | null, until }. */
export const parseTourState = (raw) => {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (value?.status === "done") return DONE_STATE;
    if (value?.status === "snoozed" && Number.isFinite(Number(value.until))) {
      return { status: "snoozed", until: Number(value.until) };
    }
  } catch {
    // unreadable: treat as never seen
  }
  return { status: null, until: 0 };
};

/** Should the tour start by itself? Not after it was finished, and not while a skip is still in force. */
export const shouldAutoStart = (state, now) => {
  if (state.status === "done") return false;
  if (state.status === "snoozed" && state.until > now) return false;
  return true;
};

const GAP = 12;

/**
 * Where to put the tour card next to a highlighted rectangle: below it, else above, else to the
 * right, else to the left. Returns { top, left } (the card's top-left corner) or null when it fits
 * nowhere, in which case the caller pins the card to the bottom of the screen.
 * `rect` is { top, left, width, height }, `card` { width, height }, `viewport` { width, height }.
 */
export const placeCard = (rect, card, viewport) => {
  const clampLeft = (left) => Math.max(GAP, Math.min(left, viewport.width - card.width - GAP));
  const clampTop = (top) => Math.max(GAP, Math.min(top, viewport.height - card.height - GAP));
  const centredLeft = clampLeft(rect.left + rect.width / 2 - card.width / 2);
  const centredTop = clampTop(rect.top + rect.height / 2 - card.height / 2);
  const options = [
    { fits: rect.top + rect.height + GAP + card.height <= viewport.height - GAP, top: rect.top + rect.height + GAP, left: centredLeft },
    { fits: rect.top - GAP - card.height >= GAP, top: rect.top - GAP - card.height, left: centredLeft },
    { fits: rect.left + rect.width + GAP + card.width <= viewport.width - GAP, top: centredTop, left: rect.left + rect.width + GAP },
    { fits: rect.left - GAP - card.width >= GAP, top: centredTop, left: rect.left - GAP - card.width },
  ];
  const found = options.find((option) => option.fits);
  return found ? { top: Math.round(found.top), left: Math.round(found.left) } : null;
};
