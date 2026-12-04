"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { updateSubjectRow, type SubjectFormState } from "@/lib/subject";
import { requireRole } from "@/lib/auth/session";

export async function updateSubject(id: number, rawName: string, rawCredit: string): Promise<SubjectFormState> {
  await requireRole("admin");
  if (!Number.isInteger(id) || id < 1) throw new Error("Invalid subject id");
  const r = await updateSubjectRow(id, rawName, rawCredit);
  if (r.message) revalidatePath("/subjects");
  return r;
}

export async function deleteSubject(id: number): Promise<void> {
  await requireRole("admin");
  if (!Number.isInteger(id) || id < 1) throw new Error("Invalid subject id");
  await sql`DELETE FROM subjects WHERE id = ${id}`;
  revalidatePath("/subjects");
}
