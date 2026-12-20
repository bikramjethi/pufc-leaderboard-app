/* global process */
/**
 * Issues a new password for one member login.
 *
 *   npm run reset-member -- 1234567
 *
 * The new password is printed once to the terminal. It is not stored anywhere readable, so
 * copy it before closing the window. The old password stops working immediately.
 */
import { isValidMemberId } from "../src/utils/member-login.js";
import { createAdminClient, generatePassword } from "./lib/member-accounts.js";

const main = async () => {
  const memberId = process.argv[2];
  if (!isValidMemberId(memberId)) {
    throw new Error("Usage: npm run reset-member -- <7-digit member ID>");
  }

  const supabase = createAdminClient();
  const { data: account, error } = await supabase
    .from("player_accounts")
    .select("player_id,member_id,user_id,is_active")
    .eq("member_id", Number(memberId))
    .maybeSingle();
  if (error) throw new Error(`Could not read player_accounts: ${error.message}`);
  if (!account) throw new Error(`No account with member ID ${memberId}.`);
  if (!account.user_id) {
    throw new Error(`Member ${memberId} has no login yet. Run create-members --apply first.`);
  }

  const { data: player } = await supabase
    .from("players")
    .select("player_name")
    .eq("id", account.player_id)
    .maybeSingle();

  const password = generatePassword();
  const { error: updateError } = await supabase.auth.admin.updateUserById(account.user_id, {
    password,
  });
  if (updateError) throw new Error(`Could not set the new password: ${updateError.message}`);

  console.log(`Member ${memberId} (${player?.player_name ?? "unknown player"})`);
  if (!account.is_active) console.log("Note: this account is marked inactive.");
  console.log(`New password: ${password}`);
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
