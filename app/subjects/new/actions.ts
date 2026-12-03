"use server";

import { requireRole } from "@/lib/auth/session";
import { insertSubjects, type SubjectFormState } from "@/lib/subject";

export type { SubjectFormState };

export async function createSubjects(rows: { name: string; credit: string }[]): Promise<SubjectFormState> {
  await requireRole("admin");
  if (!Array.isArray(rows)) return { errors: "Add at least one subject name." };
  return insertSubjects(rows);
}
