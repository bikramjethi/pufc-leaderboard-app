/* global process, Buffer */
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { MEMBER_ID_MAX, MEMBER_ID_MIN } from "../../src/utils/member-login.js";

// No 0/O/1/l/I so a password read out over chat or typed on a phone is not misread.
const PASSWORD_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export const PASSWORD_LENGTH = 14;

/**
 * Best-effort check that a key is the privileged one. A public (anon/publishable) key in the
 * service-role slot does not fail loudly: reads return empty and writes die on row-level security.
 * Returns the key's kind ("service_role", "anon", "sb_secret", ...) or null if it can't be told.
 */
export const describeKeyRole = (key) => {
  if (key.startsWith("sb_")) return key.split("_").slice(0, 2).join("_");
  try {
    return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")).role ?? null;
  } catch {
    return null;
  }
};

const PRIVILEGED_KEY_ROLES = new Set(["service_role", "sb_secret"]);

/** Service-role client. Only for local scripts: the key must never reach the browser. */
export const createAdminClient = () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required. Put them in .env (it is gitignored) and run through npm so --env-file=.env is applied."
    );
  }
  const role = describeKeyRole(key);
  if (role && !PRIVILEGED_KEY_ROLES.has(role)) {
    throw new Error(
      `SUPABASE_SERVICE_ROLE_KEY is a "${role}" key, not the service_role / secret key. In the Supabase dashboard open Project Settings > API and copy the service_role (or secret) key.`
    );
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
};

export const generatePassword = (length = PASSWORD_LENGTH) =>
  Array.from({ length }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("");

/** A random 7-digit member ID that is not in `taken`. The database unique constraint is the final guard. */
export const pickMemberId = (taken) => {
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const candidate = randomInt(MEMBER_ID_MIN, MEMBER_ID_MAX + 1);
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error("Could not find a free member ID.");
};

/**
 * What a create run has to do, given the players flagged needs_login and the existing accounts.
 * - fresh: flagged players with no account row yet (need an ID, a login and a row)
 * - pending: account rows that have no auth user yet (a previous run stopped midway)
 * - unflagged: accounts whose player is no longer flagged (reported only, never removed)
 */
export const planAccounts = (flaggedPlayers, accounts) => {
  const accountByPlayerId = new Map(accounts.map((account) => [account.player_id, account]));
  const flaggedIds = new Set(flaggedPlayers.map((player) => player.id));
  return {
    fresh: flaggedPlayers.filter((player) => !accountByPlayerId.has(player.id)),
    pending: accounts.filter((account) => !account.user_id && flaggedIds.has(account.player_id)),
    unflagged: accounts.filter((account) => !flaggedIds.has(account.player_id)),
  };
};
