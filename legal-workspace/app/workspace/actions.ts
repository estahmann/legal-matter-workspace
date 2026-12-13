"use server";

import { redirect } from "next/navigation";
import {
  activeDepartments,
  rememberDepartment,
  requireVerified,
} from "@/lib/auth/session";

/** Opens one of the person's departments; anything else is ignored. */
export async function chooseDepartmentAction(form: FormData): Promise<void> {
  const session = await requireVerified();
  const chosen = form.get("department");
  const departments = await activeDepartments(session.userId);
  const department = departments.find((candidate) => candidate.id === chosen);
  if (department !== undefined) await rememberDepartment(department.id);
  redirect("/workspace");
}
