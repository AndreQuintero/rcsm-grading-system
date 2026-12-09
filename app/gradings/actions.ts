"use server";

import { revalidatePath } from "next/cache";
import { genericAssignment, saveGenericScores } from "@/lib/admin-grading";
import { subjectInSemester } from "@/lib/academic-semester";
import { requireRole } from "@/lib/auth/session";
import { getMeeting, insertMeeting, meetingStudents, saveAttendance, saveParticipation } from "@/lib/class-work";
import { parseAttendance, parseMeeting, parseParticipation, type MeetingFormState } from "@/lib/class-work-shared";
import { saveGrades, subjectGrading, teaches } from "@/lib/grading";
import { GRADE_TYPES, parseGrades } from "@/lib/grading-shared";

type State = { errors?: Record<string, string>; message?: string };
const ids = (...n: number[]) => n.every((x) => Number.isInteger(x) && x > 0);

// Every action: an admin (any action can be posted to any path), and ids that belong together.

// Final grades of a subject, one row per student (`<type>-<studentId>`, 0–25, blank = the semester average). Only the
// rows that change are saved, so the other students' "Last saved by" and every comment stay as they were.
export async function saveFinalGradesAction(semesterId: number, subjectId: number, _prev: State, fd: FormData): Promise<State> {
  const me = await requireRole("admin");
  if (!ids(semesterId, subjectId) || !(await subjectInSemester(semesterId, subjectId))) throw new Error("Not a subject of this semester");
  const g = await subjectGrading(semesterId, subjectId);
  if (!g) throw new Error("Unknown semester or subject");
  const errors: Record<string, string> = {};
  const changed: { id: number; grades: ReturnType<typeof parseGrades>["data"] }[] = [];
  for (const s of g.students) {
    if (!GRADE_TYPES.some((t) => fd.has(`${t.key}-${s.id}`))) continue;
    const one = new FormData();
    for (const t of GRADE_TYPES) one.set(t.key, String(fd.get(`${t.key}-${s.id}`) ?? ""));
    const p = parseGrades(one);
    if (!p.data) {
      for (const [k, v] of Object.entries(p.errors)) errors[`${k}-${s.id}`] = v;
      continue;
    }
    // blank follows the semester average, so compare what would be stored
    if (GRADE_TYPES.some((t) => (p.data[t.key] ?? s.averages[t.key]) !== s.grades[t.key])) changed.push({ id: s.id, grades: p.data });
  }
  if (Object.keys(errors).length) return { errors };
  for (const c of changed) await saveGrades(semesterId, subjectId, c.id, me.userId, c.grades!, true);
  revalidatePath("/", "layout");
  return { message: changed.length ? `Saved the grades of ${changed.length} student${changed.length === 1 ? "" : "s"} in ${g.subject}.` : "Nothing changed." };
}

// A weekly meeting registered under a teacher who teaches the subject in that semester.
export async function registerWeekAction(semesterId: number, teacherId: number, subjectId: number, _prev: MeetingFormState & { meetingId?: number }, fd: FormData): Promise<MeetingFormState & { meetingId?: number }> {
  await requireRole("admin");
  if (!ids(semesterId, teacherId, subjectId) || !(await teaches(semesterId, subjectId, teacherId))) throw new Error("Teacher doesn't teach this subject");
  const values = { name: String(fd.get("name") ?? ""), heldOn: String(fd.get("heldOn") ?? "") };
  const p = parseMeeting(fd);
  if (!p.data) return { errors: p.errors, values };
  const meetingId = await insertMeeting(teacherId, semesterId, p.data);
  if (meetingId === null) return { errors: { form: "This teacher no longer teaches in this semester." }, values };
  revalidatePath("/", "layout");
  return { message: `Registered ${p.data.name}.`, meetingId };
}

const whole = (v: string, max: number) => (/^\d+$/.test(v) && Number(v) <= max ? Number(v) : null);

// One week of one subject: attendance (`att-<id>`), the assignments score (`asg-<id>`, 0..the generic assignment's
// maximum, kept on the week's generic assignment) and participation (`part-<id>`, 0–100). Participation comments the
// teacher wrote are kept. Only the students the subject grades now are written.
export async function saveWeekAction(semesterId: number, teacherId: number, subjectId: number, meetingId: number, _prev: State, fd: FormData): Promise<State> {
  const me = await requireRole("admin");
  if (!ids(semesterId, teacherId, subjectId, meetingId) || !(await teaches(semesterId, subjectId, teacherId))) throw new Error("Teacher doesn't teach this subject");
  const m = await getMeeting(teacherId, meetingId);
  if (!m || m.semesterId !== semesterId) throw new Error("Not this teacher's meeting");

  const [students, generic] = await Promise.all([meetingStudents(m.id, m.semesterId, subjectId), genericAssignment(m.id, subjectId)]);
  const allowed = students.map((s) => s.id);
  const max = generic?.maxScore ?? 100;
  const errors: Record<string, string> = {};
  const att = parseAttendance(fd);
  if (!att.data) errors.form = att.error!;
  const part = parseParticipation(fd);
  if (!part.data) Object.assign(errors, part.errors);
  const scores = new Map<number, number | null>();
  for (const id of allowed) {
    const v = String(fd.get(`asg-${id}`) ?? "").trim();
    if (v === "") scores.set(id, null);
    else if (whole(v, max) !== null) scores.set(id, Number(v));
    else errors[`asg-${id}`] = `Enter a whole number from 0 to ${max}, or leave it empty.`;
  }
  if (Object.keys(errors).length) return { errors };

  // the form has no comment field: keep the comments already written
  for (const s of students) part.data!.set(s.id, { score: part.data!.get(s.id)?.score ?? null, comment: s.marks.participationComment ?? null });
  await saveAttendance(m.id, subjectId, allowed, att.data!);
  await saveParticipation(m.id, subjectId, allowed, part.data!);
  await saveGenericScores(m, subjectId, me.userId, allowed, scores);
  revalidatePath("/", "layout");
  return { message: `Saved the class work of ${m.name}.` };
}
