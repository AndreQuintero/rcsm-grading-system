// Student status screen rules (client-safe). A student graduates after GRADUATION_SEMESTERS completed semesters
// and a completed internship.
import { todayIso } from "@/lib/dates";

export const GRADUATION_SEMESTERS = 4;

export const PROGRESS = {
  completed: "Completed",
  in_progress: "In progress",
  not_completed: "Not completed",
  withdrawal: "Withdrawal",
} as const;
export type Progress = keyof typeof PROGRESS;

// What the admin may store for the internship; NULL in the database = not completed.
export const INTERNSHIP_STATUSES = ["not_completed", "in_progress", "completed", "withdrawal"] as const satisfies readonly Progress[];
export const isInternshipStatus = (v: unknown): v is (typeof INTERNSHIP_STATUSES)[number] =>
  typeof v === "string" && (INTERNSHIP_STATUSES as readonly string[]).includes(v);

type Period = { year: number; semester: number };

// Same time order as periodKey/batchPeriod (lib/dashboard, lib/batch), which can't be imported here: they sit
// beside database code.
const key = (p: Period) => p.year * 2 + p.semester - 1;
const todayKey = (today: string) => key({ year: Number(today.slice(0, 4)), semester: Number(today.slice(5, 7)) >= 6 ? 2 : 1 });

// The semester starts on January 1 (1st semester, January–May) or June 1 (2nd, June–December) of its year.
export const semesterStart = (p: Period) => `${p.year}-${p.semester === 1 ? "01" : "06"}-01`;

// One semester of a student: the admin's withdrawal wins; then all subjects fully graded = completed; else in
// progress while the semester is current or still to come, not completed once it has ended.
export function semesterStatus(
  s: Period & { withdrawn: boolean; subjects: number; fullyGraded: number },
  today = todayIso(),
): Progress {
  if (s.withdrawn) return "withdrawal";
  if (s.subjects > 0 && s.fullyGraded === s.subjects) return "completed";
  return key(s) >= todayKey(today) ? "in_progress" : "not_completed";
}

// The internship counts only after the required semesters; until then it is not completed whatever was stored.
export function internshipStatus(completedSemesters: number, stored: string | null): Progress {
  if (completedSemesters < GRADUATION_SEMESTERS) return "not_completed";
  return isInternshipStatus(stored) ? stored : "not_completed";
}

export const canGraduate = (completedSemesters: number, internship: Progress) =>
  completedSemesters >= GRADUATION_SEMESTERS && internship === "completed";

// Why a student can't graduate yet (null when they can).
export function graduationBlocker(completedSemesters: number, internship: Progress): string | null {
  if (completedSemesters < GRADUATION_SEMESTERS)
    return `Needs ${GRADUATION_SEMESTERS} completed semesters (${completedSemesters} so far).`;
  if (internship !== "completed") return "Needs the internship completed.";
  return null;
}
