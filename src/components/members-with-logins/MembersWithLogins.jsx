import { useMemo, useState } from "react";
import { usePlayerProfiles } from "../../hooks/usePlayerProfiles.js";
import { normalizeName } from "../../utils/member-match.js";
import { getDisplayName } from "../../utils/playerDisplayName";
import { filterLoginMembers } from "../../utils/login-members.js";
import "./MembersWithLogins.css";

/**
 * Everyone who qualifies for a member login (the players an admin has flagged "needs login"),
 * A to Z, with a search box. Open to everyone, guests included; the flag is public player data.
 */
export const MembersWithLogins = () => {
  const profiles = usePlayerProfiles();
  const [search, setSearch] = useState("");
  const members = useMemo(() => filterLoginMembers(profiles), [profiles]);
  const term = normalizeName(search);
  const visible = useMemo(
    () => (term ? members.filter((name) => normalizeName(name).includes(term)) : members),
    [members, term]
  );

  return (
    <div className="members-logins">
      <div className="members-logins__toolbar">
        <input
          type="search"
          className="members-logins__search"
          placeholder="Search a member"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search members"
        />
        <span className="members-logins__count">
          {term ? `${visible.length} of ${members.length}` : members.length} member{members.length === 1 ? "" : "s"} with a login
        </span>
      </div>

      {members.length === 0 ? (
        <p className="members-logins__empty">No members with logins to show yet.</p>
      ) : visible.length === 0 ? (
        <p className="members-logins__empty">No member matches "{search.trim()}".</p>
      ) : (
        <ul className="members-logins__list">
          {visible.map((name) => (
            <li key={name} className="members-logins__item">
              {getDisplayName(name)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
