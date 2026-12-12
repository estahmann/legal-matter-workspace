# Legal Workspace — local foundation

Application root: /Users/elisabethstahmann/Development/legal-matter-workspace/legal-workspace

Canonical Git root: its parent, /Users/elisabethstahmann/Development/legal-matter-workspace. Git history and origin are preserved there. ../original-repository/README.md preserves the original source README unchanged and is no longer a separate checkout.

This is a fresh local foundation. The original starter was unavailable, and the user authorized replacement plan R1 on December 12, 2026. See DEVELOPMENT_PLAN.md and docs/blueprint.md; docs/tickets.csv contains the 35 replacement tickets. Recovery of the old ZIP is no longer required. See DEVELOPMENT_STATUS.md for implementation evidence and limitations.

## Start

From the parent folder currently open in VS Code:

```sh
cd /Users/elisabethstahmann/Development/legal-matter-workspace/legal-workspace
export PATH="$PWD/../.local/node24/node_modules/.bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
npm run dev
```

Open http://127.0.0.1:3000 (http://localhost:3000 also expected). Keep that terminal running; stop with Control+C. Restart by running npm run dev again. The server does not automatically start after a reboot.

In VS Code, choose Terminal → Run Task → Legal Workspace: Start development server. Use Terminal → Terminate Task to stop that task, then run it again to restart. Tasks are supplied in both the parent workspace and project folder. They use the local Node 24 runtime when available and otherwise your PATH. If the server is already running, stop the existing instance first; never terminate an unknown port owner.

Use lsof -nP -iTCP:3000 -sTCP:LISTEN to identify the listener. For the initial agent-started server, see the PID recorded in DEVELOPMENT_STATUS.md; send kill -TERM to that PID only after confirming it is this project's next-server process.

## Dependencies and checks

The first scaffold installation generated package-lock.json. Reinstall from that lock with npm ci. npm run check runs the complete local sequence: formatting, lint, type checking, production build and an HTTP smoke test. npm run format applies shared formatting across the Git root; npm run format:check checks it without writing. npm test alone requires npm run build first and launches a temporary production server on an OS-assigned loopback port, verifies the public page/assets and 404 response, then stops that test server. It leaves port 3000 alone. The check command is also used by the locally prepared ../.github/workflows/ci.yml; hosted CI has not been run. Individual lint/typecheck/build scripts remain available. No environment variables are required; .env.example documents that state. npm start requires a completed build and uses the same local port.

Preferred runtime is Node 24 (.nvmrc); if nvm is installed, nvm install followed by nvm use selects it. The downloaded runtime at ../.local/node24 is machine-local and ignored, not a source dependency. No global runtime was changed.

## Documentation

PROJECT_OVERVIEW.md: product scope. ARCHITECTURE.md: implemented foundation and planned boundaries. DEVELOPMENT_PLAN.md: active replacement roadmap and next work. docs/blueprint.md: replacement product requirements. docs/tickets.csv: ticket dependencies and acceptance criteria. DEVELOPMENT_STATUS.md: readiness evidence. AGENTS.md: future coding rules.

Architecture decisions and security rules: [data](docs/decisions/001-postgresql-orm.md), [identity/login](docs/decisions/002-identity.md), [role and billing policy](docs/security/access-policy.md), [threat model](docs/security/threat-model.md).
