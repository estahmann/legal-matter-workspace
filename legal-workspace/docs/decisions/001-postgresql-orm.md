# ADR-001: PostgreSQL and Drizzle

Status: selected for development, December 12, 2026. Ticket: LW-002 criterion 1. This is a design decision, not an installed or tested database implementation.

## Decision and reasons

Use PostgreSQL with Drizzle ORM, Drizzle Kit and the node-postgres driver. Keep generated/reviewed SQL migrations in source control. Prefer explicit SQL for security policies and constraints and parameterized queries through a small server-only data layer. Pin compatible stable package versions and verify Node 24 support during LW-003; this decision does not prescribe unreleased APIs from current documentation.

Drizzle fits the need to review tenant policies, transaction scope and custom SQL directly alongside TypeScript models. This is a maintainability judgment for this project, not a claim that it is inherently safer or faster than Prisma. It introduces no required managed database or paid ORM service.

## Comparison

| Criterion             | Drizzle                                                                                                         | Prisma                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Schema and migrations | TypeScript schema with SQL migration workflows; review policy/role changes explicitly                           | Schema/client and migration tooling; custom migration SQL is available where a feature needs it                                 |
| Transactions          | Transaction callbacks and rollback; selected driver must retain transaction connection affinity                 | Transaction support also suitable for atomic multi-record operations; use APIs matching the installed generation/version        |
| Tenant enforcement    | PostgreSQL RLS/policy primitives and direct SQL suit our explicit policy review                                 | RLS can also be enforced in PostgreSQL; custom SQL/transaction scoping remains possible; do not claim Prisma cannot support RLS |
| Testing               | Real PostgreSQL tests with restricted roles and pooled-connection reuse                                         | Same real PostgreSQL isolation tests would be required; mocks do not establish security                                         |
| Operations and cost   | ORM is Apache-2.0; local PostgreSQL needs no vendor account; hosting, maintenance and backup effort remain ours | ORM repository is Apache-2.0; managed offerings are separate from the core ORM; hosting/maintenance are still costs             |
| Tradeoff              | More explicit SQL and policy review to maintain                                                                 | Higher-level modeling may reduce routine CRUD work, but is not a sufficient reason to hide our policy decisions                 |

Sources checked December 12, 2026: [Drizzle migrations](https://orm.drizzle.team/docs/migrations), [transactions](https://orm.drizzle.team/docs/transactions), [RLS](https://orm.drizzle.team/docs/rls), [license](https://github.com/drizzle-team/drizzle-orm/blob/main/LICENSE); [Prisma transactions](https://www.prisma.io/docs/orm/fundamentals/transactions), [custom migration SQL](https://www.prisma.io/docs/orm/prisma-migrate/workflows/unsupported-database-features), [license](https://github.com/prisma/orm/blob/main/LICENSE). Current Prisma documentation spans changing API generations; it was used to compare capabilities, not to copy an unverified client API into this application.

## Data boundary to implement in LW-003

Use global identity records mapped to tenant memberships. Protected domain rows carry tenant_id; tenant-local uniqueness and composite foreign keys prevent cross-tenant references. Tenant selection comes from a server-verified active membership, never a trusted browser header. Before login exists, only explicit fictional test/bootstrap context is allowed in database integration tests; it must not become a public production endpoint.

Use a migration/owner credential separately from runtime credentials. Runtime must not be superuser, table owner or BYPASSRLS. Enable and force RLS on tenant-domain tables as appropriate and test actual role behavior. PostgreSQL documents owner/superuser exceptions; merely enabling RLS is insufficient. [PostgreSQL row security](https://www.postgresql.org/docs/16/ddl-rowsecurity.html).

Set verified user/tenant context transaction-locally using parameterized values on the same connection as the domain queries. Missing or invalid context fails closed. Never use a persistent pooled-connection variable as tenant identity. Tests must reuse pooled connections across two tenants, test absent context, cross-tenant read/write, uniqueness scoping and rollback. RLS defends against missing query filters; it does not protect against a fully compromised runtime that can set its own context. Query parameterization, credential isolation and server authorization remain necessary.

Identity/session lookup precedes tenant selection: isolate auth storage and narrowly scoped membership-bootstrap operations from tenant-domain repositories rather than disabling all domain RLS for authentication. Final schema separation and identity-adapter permissions must be verified in LW-003/004. Matter rules, including admin billing exceptions, are specified separately in the access policy and implemented in LW-005.

## Local provisioning and implementation gates

Inspection found Homebrew PostgreSQL 16.13 tools installed (postgres, psql, initdb, pg_ctl) and a Docker command. No running cluster or existing database contents were inspected or changed. LW-003 should prefer a dedicated project-local loopback cluster and isolated test database using the installed supported major, with ignored data/credential paths. Do not reuse, reset or change an unrelated cluster. Check current patch/security status and package compatibility when provisioning. A container is an alternative if native provisioning proves unsuitable; Docker availability alone does not prove its daemon is running or establish its licensing terms.

Migrations must be append-only after publication; reviewed fixes use new migrations. Production uses controlled migration credentials, not application startup schema push. Disaster recovery and residency are LW-023. No production storage/hosting provider is chosen here. Revisit this ADR if policy tooling, transaction behavior or identity-adapter integration fails real-database tests.

## Implementation status — LW-003, December 12, 2026

Implemented and verified as specified above: drizzle-orm 0.45.4, drizzle-kit 0.31.11 and pg 8.23.1 on Node 24 with PostgreSQL 16; separate migrator, runtime and identity roles; forced row-level security keyed to a database-verified active membership; transaction-local context; and real-database tests for absent context, cross-tenant CRUD, revocation, uniqueness scoping, rollback and pooled-connection reuse. Policies are kept in reviewed SQL migrations rather than ORM declarations. Evidence and limitations are recorded in DEVELOPMENT_STATUS.md. Identity-adapter permissions remain to be verified in LW-004.
