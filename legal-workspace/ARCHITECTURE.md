# Architecture

## Implemented foundation

Next.js App Router, React, strict TypeScript, Tailwind CSS, ESLint and npm lockfile. app/layout.tsx owns metadata and global styling; app/page.tsx is a static public foundation page. System fonts avoid a build-time Google Fonts dependency. Local server binds to 127.0.0.1:3000. Node 24 is the target (.nvmrc); a workspace-local runtime lives in ../.local/node24. Global Node is unchanged.

## Planned boundaries (not implemented)

Keep future UI components reusable and service/domain logic separate from UI. Use Next.js server capabilities and route handlers with modular services. PostgreSQL is preferred. Evaluate Prisma versus Drizzle before schema implementation; neither is selected or installed. Evaluate WorkOS versus Auth0 and independent account requirements before authentication; neither is selected or purchased. Add shadcn/ui, Lucide and TanStack Table when actual UI tickets need them.

Before storing any matters, implement tenant scoping at every data boundary, server-side authorization, matter permissions and ethical walls. Design retention, legal holds, encryption, audit history, residency and AI processing controls explicitly. Do not log confidential narratives or expose secrets to clients. SOC 2 readiness is a design goal, not a certification or implemented control.

Microsoft, Google and other providers must be optional adapters; provider failure must not block core matter access. No integrations are required for local startup. PWA and login startup are future work subject to platform support and user configuration.

Validated on Node 24.24.0. Explicit turbopack.root confines framework resolution to this app rather than unrelated parent lockfiles. See DEVELOPMENT_STATUS.md for actual checks and limitations.

## Replacement roadmap R1

The user-authorized replacement blueprint and backlog in docs/ now govern implementation. The existing stack is unchanged by this planning update. LW-001 establishes one canonical local Git project and repeatable quality checks; LW-002 evaluates current ORM/auth choices and records the threat model; LW-003–006 establish persistence, independent authentication, authorization and safe audit history before protected workflows. No database/auth provider has been selected by the plan.

The browser/PWA, spreadsheet views, reports and eventual Outlook add-in must share the same server-side services and authorization rules. Three data layers remain distinct: original attorney text and version history, structured facts linked to sources, and approved reporting. Optional adapters may propose links/updates; consequential changes require authorized review. The full provider catalog is planned scope and requires capability/licensing checks during the relevant ticket.

LW-027 voice commands depend on LW-026 proposal controls. Treat transcription and command interpretation as input adapters producing a reviewable proposal; do not let a transcription callback write directly to matter, task or calendar storage. Reuse typed-edit services with authorization, validation, version checks and audit attribution at commit. Store any retained transcript as protected source material, exclude it from diagnostics, and retain no raw audio by default. No voice provider or browser API is selected in this planning amendment.

## LW-001 implemented quality baseline

The canonical Git root is the parent legal-matter-workspace directory; this app stays in legal-workspace/ so development paths remain stable. Original history/origin are retained, and original-repository/README.md preserves the original source. Runtime, build outputs, generated types and private env files are ignored, with .env.example explicitly included.

Shared Prettier configuration lives at the Git root. App npm scripts expose format, format:check, test and check. The Node built-in test harness starts the production artifact on an OS-assigned loopback port, checks the home page, linked CSS/JavaScript and a missing route, then shuts down its own child. It is an HTTP smoke test, not browser rendering or functional security testing. The root .github/workflows/ci.yml prepares Node 24, lockfile install and the same check sequence, with read-only repository permissions and no deployment steps. It has not run on GitHub.
