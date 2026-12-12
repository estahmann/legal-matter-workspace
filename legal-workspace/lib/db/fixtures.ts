import type { LegalRole } from "./schema";

/**
 * Fictional seed fixtures (LW-003, roles LW-004). Names, organizations and addresses are
 * invented; emails use the reserved .test domain. Fixed UUIDs let tests and
 * local tooling refer to the same records. Never put real people here.
 */
export const fixtureTenants = {
  harborview: {
    id: "0b7f2a8e-1c3d-4e5f-8a9b-000000000001",
    slug: "harborview-legal",
    name: "Harborview Manufacturing — Legal Department",
  },
  alderbrook: {
    id: "0b7f2a8e-1c3d-4e5f-8a9b-000000000002",
    slug: "alderbrook-legal",
    name: "Alderbrook Health Systems — Legal Department",
  },
} as const;

export const fixtureUsers = {
  /** Active member of Harborview only. */
  avery: {
    id: "5d1e9c40-7a2b-4c3d-9e8f-000000000001",
    email: "avery.quinn@harborview.example.test",
    displayName: "Avery Quinn",
  },
  /** Active member of Alderbrook only. */
  morgan: {
    id: "5d1e9c40-7a2b-4c3d-9e8f-000000000002",
    email: "morgan.ellis@alderbrook.example.test",
    displayName: "Morgan Ellis",
  },
  /** Active member of both tenants (one global identity, two memberships). */
  casey: {
    id: "5d1e9c40-7a2b-4c3d-9e8f-000000000003",
    email: "casey.lindqvist@consulting.example.test",
    displayName: "Casey Lindqvist",
  },
  /** Revoked membership in Harborview; no active membership anywhere. */
  jordan: {
    id: "5d1e9c40-7a2b-4c3d-9e8f-000000000004",
    email: "jordan.reyes@harborview.example.test",
    displayName: "Jordan Reyes",
  },
} as const;

export const fixtureMemberships = [
  { tenant: "harborview", user: "avery", status: "active" },
  { tenant: "harborview", user: "casey", status: "active" },
  { tenant: "harborview", user: "jordan", status: "revoked" },
  { tenant: "alderbrook", user: "morgan", status: "active" },
  { tenant: "alderbrook", user: "casey", status: "active" },
] as const satisfies readonly {
  tenant: keyof typeof fixtureTenants;
  user: keyof typeof fixtureUsers;
  status: "active" | "revoked";
}[];

/**
 * Roles held by active fixture members (LW-004). Fixture people have no
 * credentials and cannot sign in; local sign-in uses a bootstrap invitation
 * (README "Local sign-in"). Casey is deliberately a member of both tenants.
 * No fixture combines Legal Administrator with Attorney (access policy).
 */
export const fixtureMembershipRoles = [
  { tenant: "harborview", user: "avery", role: "legal_administrator" },
  { tenant: "harborview", user: "casey", role: "attorney" },
  { tenant: "alderbrook", user: "morgan", role: "legal_administrator" },
  { tenant: "alderbrook", user: "casey", role: "attorney" },
] as const satisfies readonly {
  tenant: keyof typeof fixtureTenants;
  user: keyof typeof fixtureUsers;
  role: LegalRole;
}[];

/** Fixed timestamp so seeded revocations are reproducible. */
export const FIXTURE_REVOKED_AT = new Date("2026-11-30T17:00:00Z");

/** Both tenants deliberately use code "LIT" to exercise tenant-local uniqueness. */
export const fixtureBusinessUnits = [
  { tenant: "harborview", code: "LIT", name: "Litigation", lead: "avery" },
  { tenant: "harborview", code: "EMP", name: "Employment", lead: null },
  { tenant: "alderbrook", code: "LIT", name: "Litigation", lead: "morgan" },
  { tenant: "alderbrook", code: "REG", name: "Regulatory", lead: null },
] as const satisfies readonly {
  tenant: keyof typeof fixtureTenants;
  code: string;
  name: string;
  lead: keyof typeof fixtureUsers | null;
}[];
