// Client-safe grading rules, shared by the grade form and the server.

export const GRADE_MAX = 25;
// Teacher home: students at or below this share of their possible points are listed as needing attention.
export const ATTENTION_MAX_PCT = 90;
export const COMMENT_MAX = 2000;
// `short` labels narrow column headers.
export const GRADE_TYPES = [
  { key: "attendance", label: "Attendance", short: "Attendance" },
  { key: "assignments", label: "Assignments and Activities", short: "Assignments" },
  { key: "participation", label: "Participation", short: "Participation" },
  { key: "exams", label: "Midterm & Final Exam", short: "Exams" },
] as const;
export type GradeKey = (typeof GRADE_TYPES)[number]["key"];
export type Grades = Record<GradeKey, number | null>;
export type GradeFormState = { errors?: Record<string, string>; message?: string; values?: Record<string, string> };

// 2 decimals cut off, like the grades themselves (18.756 → 18.75); the inner round drops float noise (0.1 + 0.2).
export const twoDecimals = (x: number) => Math.trunc(Math.round(x * 1e6) / 1e4) / 100;

// The total is the sum of the grades given so far (each out of 25, so out of 100); `given` says how many of the 4.
export function gradeTotal(g: Partial<Grades>) {
  const given = GRADE_TYPES.map((t) => g[t.key]).filter((v): v is number => v !== null && v !== undefined);
  // grades have 2 decimals: keep the sum at 2 too (no 88.30000000000001)
  return { total: Math.round(given.reduce((a, b) => a + b, 0) * 100) / 100, given: given.length };
}

// The transcript's remark for a subject's total out of 100; a subject without all 4 grades is incomplete (INC).
export const GRADE_SCALE = [
  { min: 90, remark: "Outstanding", range: "90–100" },
  { min: 85, remark: "Very satisfactory", range: "85–89" },
  { min: 80, remark: "Satisfactory", range: "80–84" },
  { min: 75, remark: "Passed", range: "75–79" },
  { min: 0, remark: "Failed", range: "74 and below" },
] as const;
export const gradeRemark = (total: number, given: number) =>
  given < GRADE_TYPES.length ? "Incomplete" : GRADE_SCALE.find((s) => total >= s.min)!.remark;

// A typed grade: 0–25 with at most 2 decimals, else null.
export const asGrade = (raw: string) => (/^\d{1,2}(\.\d{1,2})?$/.test(raw.trim()) && Number(raw) <= GRADE_MAX ? Number(raw) : null);
export const GRADE_ERROR = `Enter a number from 0 to ${GRADE_MAX} with at most 2 decimals, or leave it empty to use the average.`;
// The error for a typed grade, shown as it is typed and checked again on the server; null when blank or valid.
export const gradeError = (raw: string) => (raw.trim() === "" || asGrade(raw) !== null ? null : GRADE_ERROR);

// Blank = follow the semester average; otherwise a number from 0 to 25 with at most 2 decimals. Validates untrusted input.
export function parseGrades(formData: FormData):
  | { data: Grades & { comment: string | null }; errors?: undefined }
  | { errors: Record<string, string>; data?: undefined } {
  const errors: Record<string, string> = {};
  const data = { comment: null } as Grades & { comment: string | null };
  for (const t of GRADE_TYPES) {
    const raw = String(formData.get(t.key) ?? "").trim();
    const v = asGrade(raw);
    if (raw === "") data[t.key] = null;
    else if (v !== null) data[t.key] = v;
    else errors[t.key] = GRADE_ERROR;
  }
  const comment = String(formData.get("comment") ?? "").trim();
  if (comment.length > COMMENT_MAX) errors.comment = `Use at most ${COMMENT_MAX} characters.`;
  data.comment = comment || null;
  if (Object.keys(errors).length) return { errors };
  return { data };
}

// Class averages for a subject. Each type averages only the students who have that grade; the total averages
// the totals of students with at least one grade. `n` = how many students counted; avg is null when n = 0.
export function gradeAverages(list: Grades[]) {
  const avg = (xs: number[]) => ({ avg: xs.length ? twoDecimals(xs.reduce((a, b) => a + b, 0) / xs.length) : null, n: xs.length });
  const byType = Object.fromEntries(
    GRADE_TYPES.map((t) => [t.key, avg(list.map((g) => g[t.key]).filter((v): v is number => v !== null))]),
  ) as Record<GradeKey, { avg: number | null; n: number }>;
  return { ...byType, total: avg(list.map(gradeTotal).filter((t) => t.given > 0).map((t) => t.total)) };
}

// Bar chart data: one entry per subject name, averaging the totals of its graded semesters (rows with ≥ 1 grade).
export function subjectAverages(rows: { subject: string; grades: Grades }[]) {
  const by = new Map<string, number[]>();
  for (const r of rows) {
    const t = gradeTotal(r.grades);
    if (t.given) by.set(r.subject, [...(by.get(r.subject) ?? []), t.total]);
  }
  return [...by].map(([subject, totals]) => ({
    subject,
    avg: twoDecimals(totals.reduce((a, b) => a + b, 0) / totals.length),
    semesters: totals.length,
  }));
}

// Gauge data: points earned out of the points possible for the grades given so far (25 per grade), so a subject that
// is only half graded doesn't count as half failed.
export function overallScore(rows: { grades: Grades }[]) {
  let earned = 0, given = 0;
  for (const r of rows) { const t = gradeTotal(r.grades); earned += t.total; given += t.given; }
  earned = Math.round(earned * 100) / 100;
  const possible = given * GRADE_MAX;
  return { earned, possible, pct: possible ? Math.round((earned / possible) * 100) : null };
}

type HomeStudent = { id: number; name: string; hasPhoto: boolean; grades: Grades };

// Teacher home: per subject, who is still missing grades (and which types); the class average per subject; and the
// up to 4 lowest scores so far at or below ATTENTION_MAX_PCT, ranked by % of the points possible for the grades given
// (same rule as the record gauge).
export function homeSummary(subjects: { subjectId: number; subject: string; students: HomeStudent[] }[]) {
  const missing = subjects
    .map((s) => {
      const byType = Object.fromEntries(GRADE_TYPES.map((t) => [t.key, s.students.filter((x) => x.grades[t.key] === null).length])) as Record<GradeKey, number>;
      return { subjectId: s.subjectId, subject: s.subject, students: s.students.filter((x) => gradeTotal(x.grades).given < 4).length, byType };
    })
    .filter((m) => m.students > 0);
  const averages = subjectAverages(subjects.flatMap((s) => s.students.map((x) => ({ subject: s.subject, grades: x.grades }))));
  const lowest = subjects
    .flatMap((s) => s.students.map((x) => ({ ...x, subjectId: s.subjectId, subject: s.subject, ...gradeTotal(x.grades) })))
    .filter((x) => x.given > 0)
    .map((x) => ({ id: x.id, name: x.name, hasPhoto: x.hasPhoto, subjectId: x.subjectId, subject: x.subject, total: x.total, possible: x.given * GRADE_MAX, pct: Math.round((x.total / (x.given * GRADE_MAX)) * 100) }))
    .filter((x) => x.pct <= ATTENTION_MAX_PCT)
    .sort((a, b) => a.pct - b.pct || a.total - b.total)
    .slice(0, 4);
  return { missing, averages, lowest };
}

// A total out of 100 split equally over the 4 grades, to the cent and summing exactly to the total: the cents left
// over go to the first grades (87.33 -> 21.84, 21.83, 21.83, 21.83). null when it isn't 0–100 with at most 2 decimals.
export function splitTotal(raw: string): [number, number, number, number] | null {
  const t = raw.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t) || Number(t) > GRADE_MAX * 4) return null;
  const cents = Math.round(Number(t) * 100), base = Math.floor(cents / 4), extra = cents % 4;
  return [0, 1, 2, 3].map((i) => (base + (i < extra ? 1 : 0)) / 100) as [number, number, number, number];
}
