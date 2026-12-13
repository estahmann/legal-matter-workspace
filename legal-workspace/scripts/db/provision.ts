/**
 * Idempotently create Legal Workspaces roles and databases (LW-003).
 * Usage: tsx scripts/db/provision.ts
 */
import { runCli } from "./config";
import { provisionAll } from "./provisioning";

runCli("provision", provisionAll);
