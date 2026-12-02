"use server";

import { revalidatePath } from "next/cache";
import { assignmentStudents, assignmentSubject } from "@/lib/assignment";
import { deleteExam, examScoresAbove, examTaken, getExam, saveExam } from "@/lib/exam";
import { examName, examTakenMessage, parseExam, type ExamFormState } from "@/lib/exam-shared";
import { requireTeacher, teaches } from "@/lib/grading";

const ids = (...n: number[]) => n.every((x) => Number.isInteger(x) && x > 0);

// Every action: a teacher who teaches this subject in this semester (any action can be posted to any path).
async function allowed(semesterId: number, subjectId: number) {
  const t = await requireTeacher();
  if (!ids(semesterId, subjectId) || !(await teaches(semesterId, subjectId, t.teacherId))) throw new Error("Not your subject");
  return t;
}

// The typed values, so the form keeps them after an error.
const echo = (fd: FormData) =>
  Object.fromEntries([...fd.entries()].filter(([k]) => k === "kind" || k === "heldOn" || k === "maxScore" || k.startsWith("score-") || k.startsWith("comment-")).map(([k, v]) => [k, String(v)]));

async function save(semesterId: number, subjectId: number, id: number | null, fd: FormData): Promise<ExamFormState> {
  const { userId } = await allowed(semesterId, subjectId);
  const values = echo(fd);
  const parsed = parseExam(fd);
  if (!parsed.data) return { errors: parsed.errors, values };
  const [head, current] = await Promise.all([assignmentSubject(semesterId, subjectId), id === null ? null : getExam(semesterId, subjectId, id)]);
  if (!head || (id !== null && !current)) return { errors: { form: "This exam no longer exists." }, values };
  const taken = { errors: { kind: examTakenMessage(head.subject, parsed.data.kind, head.period) }, values };
  if (await examTaken(semesterId, subjectId, parsed.data.kind, id)) return taken;
  const { students, batches } = await assignmentStudents(semesterId, subjectId);
  // a new exam needs students to score; an existing one can still be edited after its batches were removed
  if (!batches && id === null) return { errors: { form: "This subject has no batch yet. An admin assigns batches on the academic semester." }, values };
  const listed = students.map((s) => s.id);
  if (id !== null && (await examScoresAbove(id, parsed.data.maxScore, listed)))
    return { errors: { maxScore: "Some students no longer in the list have a score above this maximum. Use a higher maximum." }, values };
  let saved: number | null;
  try {
    saved = await saveExam(semesterId, subjectId, id, userId, parsed.data, listed);
  } catch (err) {
    // another teacher of the subject registered the same kind in the meantime
    if ((err as { code?: string }).code === "23505") return taken;
    throw err;
  }
  if (saved === null) return { errors: { form: "This exam no longer exists." }, values };
  revalidatePath("/teacher/gradings/exams", "layout");
  const name = examName(head.subject, parsed.data.kind, head.period);
  return { message: id === null ? `Registered ${name}.` : `Saved ${name}.`, values };
}

export async function createExamAction(semesterId: number, subjectId: number, _prev: ExamFormState, fd: FormData) {
  return save(semesterId, subjectId, null, fd);
}

export async function updateExamAction(semesterId: number, subjectId: number, id: number, _prev: ExamFormState, fd: FormData) {
  if (!ids(id)) throw new Error("Invalid exam id");
  return save(semesterId, subjectId, id, fd);
}

export async function deleteExamAction(semesterId: number, subjectId: number, id: number): Promise<void> {
  await allowed(semesterId, subjectId);
  if (!ids(id)) throw new Error("Invalid exam id");
  await deleteExam(semesterId, subjectId, id);
  revalidatePath("/teacher/gradings/exams", "layout");
}
