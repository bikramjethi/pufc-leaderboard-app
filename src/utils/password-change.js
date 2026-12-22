/** Shortest password a member can set. */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * First problem with a password change about to be sent, or "" when it is fine. The current
 * password itself is checked by the server (it is signed in again with it).
 */
export const validatePasswordChange = ({ current = "", next = "", confirm = "" }) => {
  if (!current) return "Enter your current password.";
  if (!next) return "Enter a new password.";
  if (next.length < MIN_PASSWORD_LENGTH) return `The new password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (next === current) return "The new password must be different from the current one.";
  if (next !== confirm) return "The two new passwords do not match.";
  return "";
};
