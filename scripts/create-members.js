/* global process */
/**
 * Creates member logins for every player flagged "Needs login".
 *
 *   npm run create-members              dry run: shows what would be created, changes nothing
 *   npm run create-members -- --apply   creates the logins
 *   npm run create-members -- --apply --out /some/dir   where the credentials CSV is written
 *
 * For each flagged player without an account it picks a unique random 7-digit member ID,
 * reserves it in player_accounts, creates a pre-confirmed Supabase Auth user
 * (<id>@members.pufc) with a generated password, and links the two. Safe to re-run: rows
 * left without a login by an interrupted run are finished, and nothing is ever deleted.
 *
 * Passwords exist only in the CSV written to --out (default ~/pufc-member-credentials, outside
 * the repo, owner-readable only). They cannot be read back later; use reset-member for that.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { memberIdToEmail } from "../src/utils/member-login.js";
import {
  createAdminClient,
  generatePassword,
  pickMemberId,
  planAccounts,
} from "./lib/member-accounts.js";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const outFlagIndex = args.indexOf("--out");
const outDir =
  outFlagIndex >= 0 && args[outFlagIndex + 1]
    ? path.resolve(args[outFlagIndex + 1])
    : path.join(os.homedir(), "pufc-member-credentials");

const UNIQUE_VIOLATION = "23505";
const MAX_ID_ATTEMPTS = 10;

const fail = (message, error) => {
  throw new Error(error ? `${message}: ${error.message}` : message);
};

// Created inside main() so a missing .env produces a readable message, not a stack trace.
let supabase;

const csvCell = (value) => `"${String(value).replace(/"/g, '""')}"`;

const loadState = async () => {
  const [playersRes, accountsRes] = await Promise.all([
    supabase.from("players").select("id,player_name,needs_login").order("player_name"),
    supabase.from("player_accounts").select("player_id,member_id,user_id,is_active"),
  ]);
  if (playersRes.error) fail("Could not read players", playersRes.error);
  if (accountsRes.error) fail("Could not read player_accounts", accountsRes.error);
  return { players: playersRes.data, accounts: accountsRes.data };
};

/** Reserve a member ID for a player. The unique constraints are the real guard against races. */
const insertAccount = async (player, takenIds) => {
  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt += 1) {
    const memberId = pickMemberId(takenIds);
    const { data, error } = await supabase
      .from("player_accounts")
      .insert({ player_id: player.id, member_id: memberId })
      .select("player_id,member_id,user_id")
      .single();
    if (!error) {
      takenIds.add(memberId);
      return data;
    }
    if (error.code !== UNIQUE_VIOLATION) fail(`Could not reserve an ID for ${player.player_name}`, error);
    takenIds.add(memberId);
  }
  return fail(`Could not reserve a free member ID for ${player.player_name}`);
};

const findAuthUserByEmail = async (email) => {
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) fail("Could not list auth users", error);
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 1000) return null;
  }
};

/** Creates (or adopts) the auth user for an account row, links it, and returns the password. */
const createLogin = async (account, playerName) => {
  const email = memberIdToEmail(account.member_id);
  const password = generatePassword();
  // Shown when the user is opened in the Supabase dashboard, so a fake email is traceable to a person.
  const userMetadata = { player_name: playerName };
  let userId;

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: userMetadata,
  });
  if (error) {
    // A previous run may have created the user but stopped before linking it.
    const existing = await findAuthUserByEmail(email);
    if (!existing) fail(`Could not create the login ${email}`, error);
    const { error: updateError } = await supabase.auth.admin.updateUserById(existing.id, {
      password,
      user_metadata: userMetadata,
    });
    if (updateError) fail(`Could not set a password for ${email}`, updateError);
    userId = existing.id;
  } else {
    userId = data.user.id;
  }

  const { error: linkError } = await supabase
    .from("player_accounts")
    .update({ user_id: userId })
    .eq("player_id", account.player_id);
  if (linkError) fail(`Could not link ${email} to its player`, linkError);
  return password;
};

const openCredentialsFile = () => {
  fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(outDir, `member-credentials-${stamp}.csv`);
  fs.writeFileSync(file, "member_id,player_name,password\n", { mode: 0o600 });
  return file;
};

const main = async () => {
  supabase = createAdminClient();
  const { players, accounts } = await loadState();
  const nameById = new Map(players.map((player) => [player.id, player.player_name]));
  const flagged = players.filter((player) => player.needs_login);
  const { fresh, pending, unflagged } = planAccounts(flagged, accounts);

  console.log(`Flagged "Needs login": ${flagged.length}`);
  console.log(`New accounts to create: ${fresh.length}`);
  console.log(`Unfinished accounts to complete: ${pending.length}`);
  if (fresh.length) console.log(`  new: ${fresh.map((p) => p.player_name).join(", ")}`);
  if (pending.length) {
    console.log(`  unfinished: ${pending.map((a) => nameById.get(a.player_id)).join(", ")}`);
  }
  if (unflagged.length) {
    console.log(
      `Accounts whose player is no longer flagged (left untouched): ${unflagged
        .map((a) => `${nameById.get(a.player_id)} (${a.member_id}${a.is_active ? "" : ", inactive"})`)
        .join(", ")}`
    );
  }

  if (fresh.length + pending.length === 0) {
    console.log("Nothing to do.");
    return;
  }
  if (!apply) {
    console.log("\nDry run: nothing was changed. Re-run with --apply to create these logins.");
    return;
  }

  const credentialsFile = openCredentialsFile();
  const takenIds = new Set(accounts.map((account) => account.member_id));
  const work = [
    ...pending.map((account) => ({ name: nameById.get(account.player_id), account })),
    ...fresh.map((player) => ({ name: player.player_name, player })),
  ];

  let created = 0;
  const failures = [];
  for (const item of work) {
    try {
      const account = item.account || (await insertAccount(item.player, takenIds));
      const password = await createLogin(account, item.name);
      fs.appendFileSync(
        credentialsFile,
        `${account.member_id},${csvCell(item.name)},${csvCell(password)}\n`
      );
      created += 1;
      console.log(`Created login ${account.member_id} for ${item.name}`);
    } catch (error) {
      failures.push(`${item.name}: ${error.message}`);
      console.error(`FAILED ${item.name}: ${error.message}`);
    }
  }

  console.log(`\nDone: ${created} created, ${failures.length} failed.`);
  console.log(`Credentials (shown only here): ${credentialsFile}`);
  console.log("Passwords cannot be read back later. Use `npm run reset-member -- <id>` to issue a new one.");
  if (failures.length) {
    console.log("Re-run with --apply to retry the failed ones.");
    process.exitCode = 1;
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
