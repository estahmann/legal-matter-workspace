import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { AppShell } from "@/components/ui/shells";
import { SubmitButton } from "@/components/ui/submit-button";
import { authServices } from "@/lib/auth/server";
import { resolveWorkspace, type Department } from "@/lib/auth/session";
import { activeMemberCount } from "@/lib/identity/admin";
import {
  combinesAdministratorAndAttorney,
  describeRoles,
} from "@/lib/identity/roles";
import { signOutAction } from "../session-actions";
import { chooseDepartmentAction } from "./actions";

export const metadata: Metadata = {
  title: "Your workspace · Legal Workspaces",
};

function DepartmentChooser({
  departments,
  currentId,
}: {
  readonly departments: readonly Department[];
  readonly currentId: string | null;
}) {
  return (
    <form action={chooseDepartmentAction} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2 font-semibold">Choose a department</legend>
        {departments.map((department) => (
          <label
            key={department.id}
            className="flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3"
          >
            <input
              type="radio"
              name="department"
              value={department.id}
              defaultChecked={department.id === currentId}
              required
              className="size-4 accent-accent"
            />
            {department.name}
          </label>
        ))}
      </fieldset>
      <div>
        <SubmitButton pendingLabel="Opening…">Open department</SubmitButton>
      </div>
    </form>
  );
}

const card = "flex flex-col gap-2 rounded-xl border border-line bg-surface p-5";

export default async function WorkspacePage() {
  const resolution = await resolveWorkspace();

  if (resolution.kind === "none") {
    return (
      <AppShell displayName={resolution.session.displayName}>
        <h1 className="text-3xl font-medium">
          You don&apos;t have access to a department
        </h1>
        <Alert
          tone="info"
          title="Your account is active, but it isn't part of a department right now."
        >
          If you think that&apos;s a mistake, ask your Legal Administrator.
        </Alert>
        <form action={signOutAction}>
          <SubmitButton variant="secondary" pendingLabel="Signing out…">
            Sign out
          </SubmitButton>
        </form>
      </AppShell>
    );
  }

  if (resolution.kind === "choose") {
    return (
      <AppShell displayName={resolution.session.displayName}>
        <h1 className="text-3xl font-medium">
          Welcome, {resolution.session.displayName}
        </h1>
        <p className="text-ink-muted">
          You belong to more than one legal department.
        </p>
        <DepartmentChooser
          departments={resolution.departments}
          currentId={null}
        />
      </AppShell>
    );
  }

  const { session, department, departments, roles, context } =
    resolution.workspace;
  const isAdministrator = roles.includes("legal_administrator");
  const combined = combinesAdministratorAndAttorney(roles);
  const members = combined
    ? await activeMemberCount(authServices().appDb, context)
    : 0;

  return (
    <AppShell
      displayName={session.displayName}
      departmentName={department.name}
    >
      <div>
        <p className="text-sm text-ink-muted">{department.name}</p>
        <h1 className="mt-1 text-3xl font-medium">
          Welcome, {session.displayName}
        </h1>
        <p className="mt-2 text-ink-muted">
          Your role here: {describeRoles(roles)}.
        </p>
      </div>

      {combined && members > 1 ? (
        <Alert
          tone="notice"
          title="Please name a Legal Administrator who isn't an attorney."
        >
          Your department has grown. Invite a colleague as Legal Administrator
          on the{" "}
          <Link href="/workspace/people" className="font-semibold underline">
            People
          </Link>{" "}
          page. When they join, your Legal Administrator role ends automatically
          and you keep working as an attorney.
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {isAdministrator ? (
          <section className={card} aria-labelledby="people-heading">
            <h2
              id="people-heading"
              className="text-[22px] leading-[30px] font-medium"
            >
              People and access
            </h2>
            <p className="text-ink-muted">
              Invite people, see who has joined, and remove access or reset
              two-step verification.
            </p>
            <Link
              href="/workspace/people"
              className="self-start font-semibold text-accent underline"
            >
              Manage people
            </Link>
          </section>
        ) : null}
        <section className={card} aria-labelledby="account-heading">
          <h2
            id="account-heading"
            className="text-[22px] leading-[30px] font-medium"
          >
            Your account
          </h2>
          <p className="text-ink-muted">
            Change your password or get new recovery codes.
          </p>
          <Link
            href="/account/security"
            className="self-start font-semibold text-accent underline"
          >
            Sign-in and security
          </Link>
        </section>
      </div>

      {departments.length > 1 ? (
        <section className={card} aria-labelledby="switch-heading">
          <h2 id="switch-heading" className="sr-only">
            Switch department
          </h2>
          <DepartmentChooser
            departments={departments}
            currentId={department.id}
          />
        </section>
      ) : null}

      <p className="text-sm text-ink-muted">
        This is an early version of Legal Workspaces. Matters, contracts and
        your home page are not available yet.
      </p>
    </AppShell>
  );
}
