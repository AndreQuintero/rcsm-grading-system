// Client-safe exam rules, shared by the exam form and the server.
import { ASSIGNMENT_COMMENT_MAX, ASSIGNMENT_MAX_SCORE } from "@/lib/assignment-shared";
import { isRealDate, ordinal } from "@/lib/dates";

export const EXAM_KINDS = [
  { key: "midterm", label: "Midterm" },
  { key: "final", label: "Final" },
] as const;
export type ExamKind = (typeof EXAM_KINDS)[number]["key"];
export const EXAM_MAX_SCORE = ASSIGNMENT_MAX_SCORE;
export const EXAM_COMMENT_MAX = ASSIGNMENT_COMMENT_MAX;

export type ExamFormState = { errors?: Record<string, string>; message?: string; values?: Record<string, string> };
export type ExamInput = { kind: ExamKind; heldOn: string; maxScore: number; scores: Map<number, number | null>; comments: Map<number, string | null> };

// lib/academic-semester's periodLabel, which can't be imported here (it pulls in the database)
const period = (p: { year: number; semester: number }) => `${p.year} – ${ordinal(p.semester)} semester`;

export const isExamKind = (k: unknown): k is ExamKind => k === "midterm" || k === "final";
export const examKindLabel = (k: ExamKind) => (k === "midterm" ? "Midterm" : "Final");

// "Bible Study Midterm exam - 2026 - 1st Semester": never stored, so a renamed subject renames its exams.
export const examName = (subject: string, kind: ExamKind, p: { year: number; semester: number }) =>
  `${subject} ${examKindLabel(kind)} exam - ${p.year} - ${ordinal(p.semester)} Semester`;

// Shown when the semester + subject already has this kind of exam (form, server and the register page).
export const examTakenMessage = (subject: string, kind: ExamKind, p: { year: number; semester: number }) =>
  `A ${kind} exam is already registered for ${subject} in ${period(p)}. Edit it instead.`;

const whole = (raw: string, max: number) => (/^\d+$/.test(raw) && Number(raw) <= max ? Number(raw) : null);

// Validates untrusted form input: kind (midterm | final), date and maximum points are required; each `score-<studentId>`
// is blank (not scored yet) or a whole number from 0 to the maximum; each `comment-<studentId>` is optional, ≤ 2000.
export function parseExam(formData: FormData):
  | { data: ExamInput; errors?: undefined }
  | { errors: Record<string, string>; data?: undefined } {
  const errors: Record<string, string> = {};
  const kind = String(formData.get("kind") ?? "");
  if (!isExamKind(kind)) errors.kind = "Choose Midterm or Final.";

  const heldOn = String(formData.get("heldOn") ?? "").trim();
  if (!heldOn) errors.heldOn = "Choose the date of the exam.";
  else if (!isRealDate(heldOn) || heldOn < "2000-01-01" || heldOn > "2100-12-31") errors.heldOn = "Enter a real date between 2000 and 2100.";

  const rawMax = String(formData.get("maxScore") ?? "").trim();
  const maxScore = whole(rawMax, EXAM_MAX_SCORE);
  if (!rawMax) errors.maxScore = "Enter the maximum points.";
  else if (!maxScore) errors.maxScore = `Enter a whole number from 1 to ${EXAM_MAX_SCORE}.`;

  const scores = new Map<number, number | null>();
  const comments = new Map<number, string | null>();
  for (const [key, value] of formData.entries()) {
    const c = /^comment-(\d+)$/.exec(key);
    if (c) {
      const text = String(value).trim();
      if (text.length > EXAM_COMMENT_MAX) errors[key] = `Use at most ${EXAM_COMMENT_MAX} characters.`;
      else comments.set(Number(c[1]), text || null);
      continue;
    }
    const m = /^score-(\d+)$/.exec(key);
    if (!m) continue;
    const raw = String(value).trim();
    if (raw === "") scores.set(Number(m[1]), null);
    else if (maxScore && whole(raw, maxScore) !== null) scores.set(Number(m[1]), Number(raw));
    // without a valid maximum, a score can't be checked: the maximum's own error says what to fix
    else if (maxScore) errors[key] = `Enter a whole number from 0 to ${maxScore}, or leave it empty.`;
  }

  if (Object.keys(errors).length) return { errors };
  return { data: { kind: kind as ExamKind, heldOn, maxScore: maxScore!, scores, comments } };
}
