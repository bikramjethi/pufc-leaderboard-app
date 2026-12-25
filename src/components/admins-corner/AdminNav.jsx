import { Select } from "../ui/index.js";
import { useMediaQuery } from "../../hooks/useMediaQuery.js";
import { groupedSections } from "./admin-sections.js";

const MOBILE_QUERY = "(max-width: 768px)";

/**
 * Navigation for the Admins Corner sections: grouped, with the active one highlighted. On a wide
 * screen it is a vertical list beside the panel; on a phone it collapses to one dropdown
 * ("Group · Section"), so adding sections never breaks the layout.
 * Props: sections (already filtered for the role), activeId, onSelect(id).
 */
export const AdminNav = ({ sections, activeId, onSelect }) => {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const groups = groupedSections(sections);

  if (isMobile) {
    return (
      <div className="admin-nav admin-nav--compact">
        <Select value={activeId} onChange={(e) => onSelect(e.target.value)} aria-label="Admin section">
          {groups.flatMap((group) =>
            group.sections.map((section) => (
              <option key={section.id} value={section.id}>
                {`${group.label} · ${section.icon} ${section.label}`}
              </option>
            ))
          )}
        </Select>
      </div>
    );
  }

  return (
    <nav className="admin-nav" aria-label="Admin sections">
      {groups.map((group) => (
        <div className="admin-nav__group" key={group.id}>
          <h4 className="admin-nav__title">
            <span aria-hidden="true">{group.icon}</span> {group.label}
          </h4>
          <ul>
            {group.sections.map((section) => (
              <li key={section.id}>
                <button
                  type="button"
                  className={`admin-nav__item${section.id === activeId ? " is-active" : ""}`}
                  aria-current={section.id === activeId ? "page" : undefined}
                  onClick={() => onSelect(section.id)}
                >
                  <span aria-hidden="true">{section.icon}</span> {section.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
};
