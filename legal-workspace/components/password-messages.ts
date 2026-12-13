import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/policy";

/** Field-level wording for the password rules, shared by every password form. */
export const PASSWORD_HINT = `Use at least ${PASSWORD_MIN_LENGTH} characters. A short sentence you'll remember works well.`;

export const PASSWORD_PROBLEMS = {
  too_short: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  too_long: `Use no more than ${PASSWORD_MAX_LENGTH} characters.`,
  mismatch: "The two passwords don't match.",
} as const;
