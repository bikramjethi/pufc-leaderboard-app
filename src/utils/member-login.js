/**
 * Member logins sign in with a 7-digit member ID. Supabase Auth needs an email, so each ID maps
 * to a synthetic one that never receives mail (accounts are created pre-confirmed).
 *
 * Plain functions only, no browser or Vite globals, so the Node scripts and the login form
 * share the exact same mapping.
 */

export const MEMBER_EMAIL_DOMAIN = "members.pufc";
export const MEMBER_ID_MIN = 1000000;
export const MEMBER_ID_MAX = 9999999;

/** Matches the check constraint on player_accounts.member_id (7 digits, no leading zero). */
export const isValidMemberId = (value) => /^[1-9]\d{6}$/.test(String(value ?? "").trim());

export const memberIdToEmail = (memberId) => `${String(memberId).trim()}@${MEMBER_EMAIL_DOMAIN}`;

/**
 * What the login form's first field means: a 7-digit member ID becomes its synthetic email, and
 * anything containing "@" is taken as a real email (staff accounts). Returns null otherwise.
 */
export const resolveLoginEmail = (identifier) => {
  const value = String(identifier ?? "").trim();
  if (isValidMemberId(value)) return memberIdToEmail(value);
  if (value.includes("@")) return value.toLowerCase();
  return null;
};
