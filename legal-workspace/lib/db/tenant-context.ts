/**
 * Transaction-scoped tenant context (LW-003, ADR-001).
 *
 * Every tenant-domain query must run inside withTenantContext. It opens a
 * transaction on one pooled connection, sets app.user_id/app.tenant_id with
 * set_config(..., is_local => true) and asks PostgreSQL to verify the active
 * membership before running the caller's work. Settings vanish at COMMIT or
 * ROLLBACK, so a reused pooled connection never inherits a previous tenant.
 *
 * The user ID must come from a server-verified session (LW-004) or a
 * recorded background-job actor, never from request input alone. The tenant
 * ID may be user-selected; the database rejects it unless the membership is
 * active. Background jobs use this same function with their recorded actor.
 */
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "./schema";

export type RuntimeDatabase = NodePgDatabase<typeof schema>;
export type TenantTransaction = Parameters<
  Parameters<RuntimeDatabase["transaction"]>[0]
>[0];

export interface TenantContextRequest {
  /** Authenticated user ID from a verified server session or job record. */
  readonly userId: string;
  /** Tenant the user is acting in; verified against active membership. */
  readonly tenantId: string;
}

export interface VerifiedTenantContext extends TenantContextRequest {
  readonly verified: true;
}

/** Thrown when context is malformed or the membership is missing/revoked. */
export class TenantContextError extends Error {
  constructor() {
    // Deliberately generic: do not reveal whether the tenant or user exists.
    super("Tenant context could not be established.");
    this.name = "TenantContextError";
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function withTenantContext<T>(
  db: RuntimeDatabase,
  request: TenantContextRequest,
  work: (tx: TenantTransaction, context: VerifiedTenantContext) => Promise<T>,
): Promise<T> {
  if (
    !UUID_PATTERN.test(request.userId) ||
    !UUID_PATTERN.test(request.tenantId)
  ) {
    throw new TenantContextError();
  }

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.user_id', ${request.userId}, true),
                 set_config('app.tenant_id', ${request.tenantId}, true)`,
    );
    const verification = await tx.execute<{ tenant_id: string | null }>(
      sql`select app.current_tenant_id() as tenant_id`,
    );
    const verifiedTenantId = verification.rows[0]?.tenant_id ?? null;
    if (verifiedTenantId?.toLowerCase() !== request.tenantId.toLowerCase()) {
      // Throwing inside the callback rolls the transaction back.
      throw new TenantContextError();
    }
    return work(tx, {
      userId: request.userId,
      tenantId: verifiedTenantId,
      verified: true,
    });
  });
}
