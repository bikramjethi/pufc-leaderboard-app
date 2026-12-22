import { normalizeName } from "../member-match.js";
import { PROFILE_COUNTED_TOTAL, profileFilledCount, rowToProfile } from "../member-profile.js";
import { entry, makeBadge } from "./rank.js";
import { PARTNER_BADGE_MIN_VOTES } from "./badge-rules.js";

/** Badges from what members put in their profiles (`profileRows` are member_profiles rows with player_name). */

/** "Partner in crime" picks are stored as the picked player's name: normalised name -> { name, count }. */
export const partnerPickCounts = (rows) => {
  const votes = new Map();
  (rows ?? []).forEach((row) => {
    const picked = String(row?.partner_in_crime ?? "").trim();
    const key = normalizeName(picked);
    if (!key || key === normalizeName(row.player_name)) return;
    votes.set(key, { name: picked, count: (votes.get(key)?.count ?? 0) + 1 });
  });
  return votes;
};

export const buildProfileBadges = ({ profileRows }) => {
  const rows = profileRows ?? [];
  const out = [];

  rows.forEach((row) => {
    if (row?.player_name && profileFilledCount(rowToProfile(row)) === PROFILE_COUNTED_TOTAL) {
      out.push(entry(row.player_name, makeBadge("profileComplete")));
    }
  });

  const votes = partnerPickCounts(rows);
  const top = Math.max(0, ...[...votes.values()].map((v) => v.count));
  if (top >= PARTNER_BADGE_MIN_VOTES) {
    votes.forEach((v) => {
      if (v.count === top) out.push(entry(v.name, makeBadge("partnerVotes", { value: v.count })));
    });
  }
  return out;
};
