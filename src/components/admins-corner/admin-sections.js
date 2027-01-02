/**
 * The Admins Corner sections, grouped for the navigation. To add one: add an entry here and render
 * it in AdminsCorner's renderPanel. `adminOnly` sections are hidden from editors, who are staff
 * but not admins.
 */
export const ADMIN_GROUPS = [
  { id: "matches", label: "Matches & players", icon: "⚽" },
  { id: "ratings", label: "Ratings", icon: "🎴" },
  { id: "awards", label: "Awards", icon: "🏆" },
  { id: "site", label: "Site content", icon: "✨" },
  { id: "access", label: "Access & config", icon: "⚙️" },
];

export const ADMIN_SECTIONS = [
  { id: "match-entry", group: "matches", icon: "📝", label: "Match Entry" },
  { id: "add-player", group: "matches", icon: "➕", label: "Add Player" },
  { id: "missed-games", group: "matches", icon: "🚫", label: "Missed games" },
  { id: "season-control", group: "matches", icon: "🗓️", label: "Season Control", adminOnly: true },
  { id: "backfill", group: "matches", icon: "🔁", label: "Backfill" },
  { id: "fifa-ratings", group: "ratings", icon: "🎴", label: "FIFA ratings" },
  { id: "rating-insights", group: "ratings", icon: "📊", label: "Rating Insights", adminOnly: true },
  { id: "ballon-dor", group: "awards", icon: "🏆", label: "Ballon d'Or", adminOnly: true },
  { id: "yearly-awards", group: "awards", icon: "🎖️", label: "Yearly Awards", adminOnly: true },
  { id: "rondo", group: "site", icon: "🤖", label: "Rondo" },
  { id: "personalization", group: "site", icon: "✨", label: "Personalization" },
  { id: "ticker", group: "site", icon: "📰", label: "Ticker", adminOnly: true },
  { id: "birthdays", group: "site", icon: "🎂", label: "Birthdays", adminOnly: true },
  { id: "app-config", group: "access", icon: "⚙️", label: "Config" },
  { id: "member-logins", group: "access", icon: "🔑", label: "Member logins", adminOnly: true },
];

export const DEFAULT_SECTION_ID = "match-entry";

/** The sections this role may open (admin sees everything; editors do not see adminOnly ones). */
export const sectionsForRole = (role) => ADMIN_SECTIONS.filter((section) => !section.adminOnly || role === "admin");

/** [{ ...group, sections }] for the groups that have at least one visible section, in display order. */
export const groupedSections = (sections) =>
  ADMIN_GROUPS.map((group) => ({ ...group, sections: sections.filter((section) => section.group === group.id) })).filter(
    (group) => group.sections.length > 0
  );

/** `id` when the role may open it, otherwise the default section (so a stale or forbidden id never lands on the wrong panel). */
export const resolveSectionId = (id, sections) =>
  sections.some((section) => section.id === id) ? id : DEFAULT_SECTION_ID;
