/**
 * Legal role names as people see them (access policy and user guide). The
 * stored values are the schema's legalRoles.
 */
import { legalRoles, type LegalRole } from "../db/schema";

export const roleLabels: Readonly<Record<LegalRole, string>> = {
  attorney: "Attorney",
  paralegal: "Paralegal",
  legal_administrative_staff: "Legal administrative staff",
  legal_administrator: "Legal Administrator",
  leadership: "Leadership",
};

/** One-line descriptions, matching docs/user-guide/README.md. */
export const roleDescriptions: Readonly<Record<LegalRole, string>> = {
  attorney: "Responsible for legal matters.",
  paralegal: "Works on matters with an attorney.",
  legal_administrative_staff:
    "Supports the legal team with tasks delegated to them.",
  legal_administrator:
    "Manages Legal Workspaces for the department: its people, roles and settings.",
  leadership: "Reviews the legal department's reporting.",
};

export function isLegalRole(value: unknown): value is LegalRole {
  return (
    typeof value === "string" &&
    (legalRoles as readonly string[]).includes(value)
  );
}

/** "Attorney", "Paralegal and Leadership", "A, B and C", in a fixed order. */
export function describeRoles(roles: readonly LegalRole[]): string {
  const labels = legalRoles
    .filter((role) => roles.includes(role))
    .map((role) => roleLabels[role]);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels.at(-1) ?? ""}`;
}

/**
 * The system manager is not an attorney (access policy, user decision of
 * December 12, 2026); only an operator's first invitation into an empty
 * department may combine the two, and the database re-checks that case.
 */
export function combinesAdministratorAndAttorney(
  roles: readonly LegalRole[],
): boolean {
  return roles.includes("legal_administrator") && roles.includes("attorney");
}
