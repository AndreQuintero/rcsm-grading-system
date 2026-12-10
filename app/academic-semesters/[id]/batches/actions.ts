"use server";

import { revalidatePath } from "next/cache";
import { subjectInSemester } from "@/lib/academic-semester";
import { requireRole } from "@/lib/auth/session";
import { bindBatch, unbindBatch } from "@/lib/grading";

const ids = (...n: number[]) => n.every((x) => Number.isInteger(x) && x > 0);

// Admin only, and only for a subject taught in this semester.
async function allowed(semesterId: number, subjectId: number, batchId: number) {
  await requireRole("admin");
  if (!ids(semesterId, subjectId, batchId) || !(await subjectInSemester(semesterId, subjectId))) throw new Error("Forbidden");
}

const refresh = () => {
  revalidatePath("/academic-semesters", "layout");
  revalidatePath("/teacher", "layout");
};

export async function assignBatchAction(semesterId: number, subjectId: number, batchIds: number[]): Promise<{ error?: string }> {
  if (!Array.isArray(batchIds) || batchIds.length === 0) throw new Error("Forbidden");
  for (const batchId of batchIds) await allowed(semesterId, subjectId, batchId);
  const refused = (await Promise.all(batchIds.map((b) => bindBatch(semesterId, subjectId, b)))).filter((ok) => !ok).length;
  refresh();
  if (refused) return { error: `${refused === 1 ? "A batch is" : `${refused} batches are`} not in this semester any more. Reload and try again.` };
  return {};
}

// Grades are kept: assigning the batch again shows them.
export async function unassignBatchAction(semesterId: number, subjectId: number, batchId: number): Promise<void> {
  await allowed(semesterId, subjectId, batchId);
  await unbindBatch(semesterId, subjectId, batchId);
  refresh();
}
