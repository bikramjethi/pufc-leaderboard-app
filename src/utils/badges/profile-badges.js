import { normalizeName } from "../member-match.js";
import { PROFILE_FIELDS, profileFilledCount, rowToProfile } from "../member-profile.js";
import { entry, makeBadge } from "./rank.js";

/** Badges from what members put in their profiles (`profileRows` are member_profiles rows with player_name). */

/** Votes needed before "most wanted partner" is awarded. */
export const PARTNER_BADGE_MIN_VOTES = 2;

export const buildProfileBadges = ({ profileRows }) => {
  const rows = profileRows ?? [];
  const out = [];

  rows.forEach((row) => {
    if (row?.player_name && profileFilledCount(rowToProfile(row)) === PROFILE_FIELDS.length) {
      out.push(entry(row.player_name, makeBadge("profileComplete")));
    }
  });

  // "Partner in crime" picks are stored as the picked player's name; count the picks per player.
  const votes = new Map(); // normalised name -> { name, count }
  rows.forEach((row) => {
    const picked = String(row?.partner_in_crime ?? "").trim();
    const key = normalizeName(picked);
    if (!key || key === normalizeName(row.player_name)) return;
    votes.set(key, { name: picked, count: (votes.get(key)?.count ?? 0) + 1 });
  });
  const top = Math.max(0, ...[...votes.values()].map((v) => v.count));
  if (top >= PARTNER_BADGE_MIN_VOTES) {
    votes.forEach((v) => {
      if (v.count === top) out.push(entry(v.name, makeBadge("partnerVotes", { value: v.count })));
    });
  }
  return out;
};
