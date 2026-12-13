/**
 * Accept each authenticator code only once while it is valid (NIST SP
 * 800-63B 5.1.4.2; RFC 6238 5.2). Better Auth verifies the code; this records
 * it afterwards. The primary key makes the claim atomic, so of two
 * concurrent uses of one code exactly one succeeds. Runs as lw_identity.
 */
import { createHash } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { usedAuthenticatorCodes } from "../db/schema";
import type { RuntimeDatabase } from "../db/tenant-context";
import { AUTHENTICATOR_CODE_REUSE_SECONDS } from "../auth/policy";

function codeDigest(userId: string, code: string): string {
  return createHash("sha256").update(`${userId}:${code}`, "utf8").digest("hex");
}

/** True the first time a code is used; false if it was used recently. */
export async function claimAuthenticatorCode(
  identityDb: RuntimeDatabase,
  userId: string,
  code: string,
  now: Date = new Date(),
): Promise<boolean> {
  const cutoff = new Date(
    now.getTime() - AUTHENTICATOR_CODE_REUSE_SECONDS * 1000,
  );
  await identityDb
    .delete(usedAuthenticatorCodes)
    .where(
      and(
        eq(usedAuthenticatorCodes.userId, userId),
        lt(usedAuthenticatorCodes.usedAt, cutoff),
      ),
    );
  const claimed = await identityDb
    .insert(usedAuthenticatorCodes)
    .values({ userId, codeDigest: codeDigest(userId, code), usedAt: now })
    .onConflictDoNothing()
    .returning({ userId: usedAuthenticatorCodes.userId });
  return claimed.length === 1;
}
