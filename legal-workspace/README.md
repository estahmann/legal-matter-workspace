# Legal Workspaces — local foundation

Application root: /Users/elisabethstahmann/Development/legal-matter-workspace/legal-workspace

Canonical Git root: its parent, /Users/elisabethstahmann/Development/legal-matter-workspace. Git history and origin are preserved there. ../original-repository/README.md preserves the original source README unchanged and is no longer a separate checkout.

This is a fresh local foundation. The original starter was unavailable, and the user authorized replacement plan R1 on December 12, 2026. See DEVELOPMENT_PLAN.md and docs/blueprint.md; docs/tickets.csv contains the replacement tickets (42 after the December 12, 2026 contracts and design amendments). Recovery of the old ZIP is no longer required. See DEVELOPMENT_STATUS.md for implementation evidence and limitations.

## Start

From the parent folder currently open in VS Code:

```sh
cd /Users/elisabethstahmann/Development/legal-matter-workspace/legal-workspace
export PATH="$PWD/../.local/node24/node_modules/.bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
npm run dev
```

Open http://127.0.0.1:3000 (http://localhost:3000 also expected). Keep that terminal running; stop with Control+C. Restart by running npm run dev again. The server does not automatically start after a reboot.

In VS Code, choose Terminal → Run Task → Legal Workspaces: Start development server. Use Terminal → Terminate Task to stop that task, then run it again to restart. Tasks are supplied in both the parent workspace and project folder. They use the local Node 24 runtime when available and otherwise your PATH. If the server is already running, stop the existing instance first; never terminate an unknown port owner.

Use lsof -nP -iTCP:3000 -sTCP:LISTEN to identify the listener. For the initial agent-started server, see the PID recorded in DEVELOPMENT_STATUS.md; send kill -TERM to that PID only after confirming it is this project's next-server process.

## Local database (LW-003)

A dedicated, project-local PostgreSQL 16 cluster stores fictional data only. It lives in the ignored ../.local/postgres16/ folder, listens on 127.0.0.1:55432 only (no Unix socket), and requires SCRAM password authentication. It is independent of any other PostgreSQL installation or cluster on the machine; the scripts never stop, reset or modify anything outside that folder and the two project databases.

Prerequisites: Homebrew PostgreSQL 16 tools on PATH (initdb, pg_ctl, postgres), plus openssl and lsof. Run all commands from this folder with the Node 24 PATH export shown above.

| Task                                   | Command                                           | Notes                                                                                                                                                  |
| -------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First-time cluster creation            | `npm run db:cluster -- init`                      | Refuses if the data folder exists or port 55432 is taken. Generates random role passwords into ../.local/postgres16/secrets.env (mode 600).            |
| Start / stop / status                  | `npm run db:cluster -- start` / `stop` / `status` | Stop only ever targets this project's data folder. The cluster does not start automatically after a reboot.                                            |
| Roles, databases, migrations and seed  | `npm run db:setup`                                | Idempotent: provisions roles and both databases, applies migrations to dev, seeds fictional fixtures.                                                  |
| Apply migrations                       | `npm run db:migrate` (add `-- --database=test`)   | Runs as lw_migrator. Never use `drizzle-kit push`.                                                                                                     |
| Seed fictional fixtures                | `npm run db:seed` (add `-- --database=test`)      | Idempotent; two fictional tenants, four users, memberships (one revoked) and business units.                                                           |
| Reset the dev database                 | `npm run db:reset -- --database=dev --yes`        | Destroys all dev data. Follow with `npm run db:migrate && npm run db:seed`. Without `--yes` it refuses.                                                |
| Real-database isolation tests          | `npm run test:db`                                 | Resets, migrates and seeds legal_workspace_test, then runs tests/db against it. Never touches the dev database.                                        |
| New migration after editing the schema | `npm run db:generate -- --name=short_description` | Review the generated SQL before committing. Security policies go in a reviewed custom migration (`-- --custom`). Published migrations are append-only. |

Safeguards: every mutating script refuses non-loopback hosts and any database other than legal_workspace_dev/legal_workspace_test. Scripts print role and database names only, never passwords or connection strings. The data folder, log and secrets file are git-ignored.

Roles: lw_admin is the cluster bootstrap superuser used only by provision/reset. lw_migrator owns the schema and runs migrations/seed. lw_app is the runtime role: not superuser, not owner and NOBYPASSRLS. lw_identity is reserved for sign-in/membership bootstrap and cannot read tenant-domain tables. The application must use lw_app only; copy its password into .env.local as described in .env.example.

Tenant context: server code runs tenant-domain queries inside `withTenantContext` (lib/db/tenant-context.ts). It sets the user and tenant transaction-locally and PostgreSQL row-level security admits rows only when that user has an active membership in that tenant; anything else returns no rows and rejects writes. See DEVELOPMENT_STATUS.md for the tested guarantees and limitations.

## Local sign-in (LW-004)

Sign-in uses self-hosted Better Auth with invitations, passwords and authenticator-app two-step verification; see [ADR-003](docs/decisions/003-identity-mapping-and-sign-in.md). Everything below is local development with fictional people on the reserved .test domain. End-user instructions are in the [user guide](docs/user-guide/README.md).

First-time setup, with the local cluster running (see "Local database"):

1. Copy the "Sign-in (LW-004)" block from .env.example into .env.local (git-ignored; keep it mode 600). Copy LW_DB_IDENTITY_PASSWORD from ../.local/postgres16/secrets.env. Generate BETTER_AUTH_SECRET with the command shown in .env.example; never reuse a value from anywhere else. Keep `LW_AUTH_BASE_URL=http://127.0.0.1:3000`.
2. `npm run db:migrate` applies the sign-in migrations (0002–0004).
3. Start the server with `npm run dev`. Only one `next dev` may run per project folder; if one is already running, use it rather than starting another, and never stop a server you didn't start.

| Task                                      | Command                                                                                                          | Notes                                                                                                                                                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invite a department's Legal Administrator | `npm run auth:bootstrap -- --tenant=harborview-legal --email=quinn.harper@harborview.test --name="Quinn Harper"` | Operator tool, runs as lw_migrator. Departments: harborview-legal, alderbrook-legal. `--attorney` also grants Attorney, only for a department with no members. Add `--database=test` for the test database. |
| Read emails the workspace sends           | Open the newest .eml file in ../.local/mailbox                                                                   | Development mailbox (LW_MAILBOX_DIR overrides it). Files are readable only by you and contain one-time links: never copy them into tickets, chat or documentation.                                          |
| Accept the invitation and sign in         | Open the invitation link from the .eml file                                                                      | You choose a password, then set up two-step verification with any authenticator app. Setting it up needs JavaScript in the browser.                                                                         |
| Reset two-step verification as operator   | `npm run auth:reset-two-step -- --email=quinn.harper@harborview.test --identity-confirmed`                       | Only for a person no Legal Administrator may reset: a department's only Legal Administrator, or a member of several departments. Confirm who is asking first. Notices go to the mailbox.                    |
| Remove all local sign-in data             | `npm run db:reset -- --database=dev --yes`, then `npm run db:migrate && npm run db:seed`                         | Destroys every dev account, session, invitation and notice along with the rest of the dev data.                                                                                                             |

Production refuses to start sign-in until it is configured safely: an https LW_AUTH_BASE_URL, LW_TRUSTED_CLIENT_IP_HEADER naming the header the proxy sets, and a real mail transport. No mail transport exists yet (LW-023), so production sign-in cannot run; `next start` answers 500 with a generic page and logs AuthConfigError. Better Auth telemetry must stay off.

Sessions last at most 8 hours and end after 30 minutes without activity. Abuse limits, the one-time use of authenticator codes and every other control are described in ADR-003 and tested by `npm run test:db`.

## Dependencies and checks

The first scaffold installation generated package-lock.json. Reinstall from that lock with npm ci. npm run check runs the complete local sequence: formatting, the documentation check (npm run docs:check), lint, type checking, unit tests, production build and an HTTP smoke test. npm run test:unit runs tests/unit alone: fast tests of code that needs no database or server, such as the logo's contrast in both themes, read from the colour tokens in app/globals.css. npm run format applies shared formatting across the Git root; npm run format:check checks it without writing. npm test alone requires npm run build first and launches a temporary production server on an OS-assigned loopback port, verifies the public page/assets and 404 response, then stops that test server. It leaves port 3000 alone. npm run check needs no database; run npm run test:db separately with the local cluster running. ../.github/workflows/ci.yml runs npm run check, a schema-to-migration drift check, and npm run test:db against a disposable PostgreSQL 16 service container. Individual lint/typecheck/build scripts remain available. The public page needs no environment variables; .env.example documents the server-only database settings. npm start requires a completed build and uses the same local port.

A package.json override pins drizzle-kit's nested @esbuild-kit/core-utils to esbuild 0.25.12, resolving GHSA-67mh-4wv8-2f99 (moderate) without downgrading drizzle-kit. Remove the override when drizzle-kit no longer depends on @esbuild-kit.

Preferred runtime is Node 24 (.nvmrc); if nvm is installed, nvm install followed by nvm use selects it. The downloaded runtime at ../.local/node24 is machine-local and ignored, not a source dependency. No global runtime was changed.

## Documentation

PROJECT_OVERVIEW.md: product scope. ARCHITECTURE.md: implemented foundation and planned boundaries. DEVELOPMENT_PLAN.md: active replacement roadmap and next work. docs/blueprint.md: replacement product requirements. docs/tickets.csv: ticket dependencies and acceptance criteria. DEVELOPMENT_STATUS.md: readiness evidence. AGENTS.md: future coding rules.

Architecture decisions and security rules: [data](docs/decisions/001-postgresql-orm.md), [identity/login](docs/decisions/002-identity.md), [role and billing policy](docs/security/access-policy.md), [threat model](docs/security/threat-model.md).

Documentation rules and end-user instructions: the [documentation standard](docs/documentation-standard.md) says what documentation every ticket owes, including user instructions, and how to write it. The [user guide](docs/user-guide/README.md) holds task-based end-user instructions organized by role. npm run docs:check (part of npm run check) verifies relative links, image alt text and link text across the repository's Markdown.
