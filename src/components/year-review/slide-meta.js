/** Icons for the slides that have no picture of their own, shared by the screen and the shared image. */
export const SLIDE_ICONS = {
  intro: "🎬",
  numbers: "📊",
  "months-played": "📅",
  "busiest-month": "🔥",
  "months-goals": "⚽",
  "first-goal": "🥇",
  "best-match": "⭐",
  "hat-tricks": "🎩",
  "scoring-streak": "🚀",
  "months-clean-sheets": "🧤",
  "the-wall": "🧱",
  "attendance-streak": "🔁",
  comeback: "↩️",
  "win-streak": "🏆",
  "biggest-win": "💪",
  "heaviest-loss": "🌧️",
  "unbeaten-run": "🛡️",
  "day-split": "🌗",
  positions: "📍",
  "lucky-charm": "🍀",
  partners: "🤝",
  nemesis: "😈",
  "own-goals": "🙈",
  "full-houses": "🏟️",
  rankings: "📈",
  "every-game-counts": "💚",
  "first-and-last": "🗓️",
  awards: "🏅",
  archetype: "✨",
  "squad-recap": "👥",
  poster: "🎉",
};

/** The slides that show twelve month cards. */
export const MONTH_SLIDE_IDS = new Set(["months-played", "months-goals", "months-clean-sheets"]);

export const slideIcon = (slide) => (slide.id === "archetype" ? slide.data.emoji : SLIDE_ICONS[slide.id] ?? "⚽");
