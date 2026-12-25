import { photoFromRow, profileCompletion, rowToProfile } from "../member-profile.js";
import { entry, makeBadge } from "./rank.js";
import { PICK_BADGE_MIN_VOTES } from "./badge-rules.js";
import { PICK_BADGES, pickCounts } from "./pick-badges.js";

/** Badges from what members put in their profiles (`profileRows` are member_profiles rows with player_name). */

export const buildProfileBadges = ({ profileRows, rosterNames }) => {
  const rows = profileRows ?? [];
  const out = [];

  rows.forEach((row) => {
    if (row?.player_name && profileCompletion(rowToProfile(row), photoFromRow(row)).complete) {
      out.push(entry(row.player_name, makeBadge("profileComplete")));
    }
  });

  // Each teammate question gives its badge to whoever is picked most (a tie shares it).
  PICK_BADGES.forEach(({ type, column }) => {
    const votes = pickCounts(rows, column, [...(rosterNames ?? []), ...rows.map((row) => row?.player_name)]);
    const top = Math.max(0, ...[...votes.values()].map((v) => v.count));
    if (top < PICK_BADGE_MIN_VOTES) return;
    votes.forEach((v) => {
      if (v.count === top) out.push(entry(v.name, makeBadge(type, { value: v.count })));
    });
  });
  return out;
};
