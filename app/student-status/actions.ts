"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { isRealDate } from "@/lib/dates";
import { setGraduated, setInternship, setWithdrawal } from "@/lib/student-status";

type Result = { error?: string; message?: string };
const validId = (n: number) => Number.isInteger(n) && n > 0;

function done(error: string | null, message: string): Result {
  if (error) return { error };
  revalidatePath("/student-status");
  revalidatePath("/students");
  revalidatePath("/student-records", "layout");
  return { message };
}

export async function withdrawalAction(studentId: number, semesterId: number, on: boolean): Promise<Result> {
  await requireRole("admin");
  if (!validId(studentId) || !validId(semesterId)) throw new Error("Invalid id");
  return done(await setWithdrawal(studentId, semesterId, on === true), on ? "Marked as withdrawal." : "Withdrawal removed.");
}

export async function internshipAction(studentId: number, formData: FormData): Promise<Result> {
  await requireRole("admin");
  if (!validId(studentId)) throw new Error("Invalid id");
  const on = String(formData.get("internshipOn") ?? "").trim();
  if (on && !isRealDate(on)) return { error: "Enter a valid internship date." };
  return done(await setInternship(studentId, on || null, String(formData.get("internshipStatus") ?? "")), "Internship saved.");
}

export async function graduationAction(studentId: number, on: boolean): Promise<Result> {
  await requireRole("admin");
  if (!validId(studentId)) throw new Error("Invalid id");
  return done(await setGraduated(studentId, on === true), on ? "Marked as graduated." : "Graduation undone.");
}
