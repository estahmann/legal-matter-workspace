# Legal Matter Workspace

This folder is the canonical local Git working tree, retaining the existing repository history and origin. The application is in [legal-workspace](legal-workspace/README.md); run npm commands there. The original GitHub README is preserved unchanged in [original-repository/README.md](original-repository/README.md), which is now a historical source directory rather than a separate checkout.

Start the app using the VS Code Legal Workspaces task or the application README. Open http://127.0.0.1:3000. Machine-local Node 24 lives in .local/node24 and is ignored; a fresh clone can instead use its own Node 24 installation.

The [replacement development plan R1](legal-workspace/DEVELOPMENT_PLAN.md), [product blueprint](legal-workspace/docs/blueprint.md) and [ticket backlog](legal-workspace/docs/tickets.csv) govern implementation. See [development status](legal-workspace/DEVELOPMENT_STATUS.md) for criterion-level evidence and limitations. Every ticket ships the documentation listed in the [documentation standard](legal-workspace/docs/documentation-standard.md), including end-user instructions in the [user guide](legal-workspace/docs/user-guide/README.md). Development uses one branch per ticket and pull requests into main. External deployment is not authorized.

## Local checks

```sh
cd legal-workspace
npm ci
npm run check
npm run test:db   # needs the local database cluster; see legal-workspace/README.md
```

Use Node 24. The check command verifies formatting and documentation links, alt text and link text across this repository, then lint, strict types, a production build and the HTTP smoke test. The test launches its own temporary production server and closes it afterward. It does not use or stop the development server on port 3000.

The GitHub workflow in .github/workflows/ci.yml runs npm ci, a dependency audit and registry-signature verification, npm run check, a schema-to-migration drift check and the real-database isolation tests (npm run test:db) against a disposable PostgreSQL 16 container. Every pull request must pass it before merging.
