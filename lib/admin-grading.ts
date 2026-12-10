import { sql } from "@/lib/db";
import { saveAssignment } from "@/lib/assignment";
import { semesterDetail } from "@/lib/dashboard";
import { teacherSubjects } from "@/lib/grading";

// Admin grading: an admin types in the grades teachers hand in on paper. Same data as the teacher screens.

// Every teacher of the semester with their subjects (batches, students, fully graded) and their weekly meeting count.
export async function semesterGradingTeachers(semesterId: number) {
  const { teachers } = await semesterDetail(semesterId);
  const [subjects, meetings] = await Promise.all([
    Promise.all(teachers.map((t) => teacherSubjects(semesterId, t.id))),
    sql`SELECT teacher_id, count(*)::int AS n FROM class_meetings WHERE academic_semester_id = ${semesterId} GROUP BY teacher_id`,
  ]);
  const count = new Map(meetings.map((m) => [m.teacher_id as number, m.n as number]));
  return teachers.map((t, i) => ({ ...t, subjects: subjects[i], meetings: count.get(t.id) ?? 0 }));
}

// The teachers of a subject in a semester, by name.
export async function subjectTeachers(semesterId: number, subjectId: number): Promise<string[]> {
  const rows = await sql`SELECT t.full_name FROM academic_semester_teacher_subjects x JOIN teachers t ON t.id = x.teacher_id
    WHERE x.academic_semester_id = ${semesterId} AND x.subject_id = ${subjectId} ORDER BY t.full_name`;
  return rows.map((r) => r.full_name as string);
}

// A teacher's weekly meetings of a semester, newest first, with how many assignments each has for the subject.
export async function teacherMeetings(teacherId: number, semesterId: number, subjectId: number) {
  const rows = await sql`
    SELECT m.id, m.name, m.held_on::text AS held_on,
      (SELECT count(*) FROM assignments a WHERE a.meeting_id = m.id AND a.subject_id = ${subjectId})::int AS assignments,
      (SELECT count(*) FROM class_meeting_marks mk WHERE mk.meeting_id = m.id AND mk.subject_id = ${subjectId})::int AS marks
    FROM class_meetings m WHERE m.teacher_id = ${teacherId} AND m.academic_semester_id = ${semesterId}
    ORDER BY m.held_on DESC, m.id DESC`;
  return rows.map((r) => ({ id: r.id as number, name: r.name as string, heldOn: r.held_on as string, assignments: r.assignments as number, marks: r.marks as number }));
}

// The week's generic assignment (user's suggestion): the admin types one assignments score per student, kept on an
// assignment of the meeting + subject with this name, created the first time a score is saved.
export const GENERIC_ASSIGNMENT = "Assignments and activities";
export const GENERIC_MAX = 100;

export async function genericAssignment(meetingId: number, subjectId: number) {
  const [a] = await sql`
    SELECT a.id, a.max_score,
      coalesce((SELECT json_object_agg(sc.student_id, sc.score) FROM assignment_scores sc WHERE sc.assignment_id = a.id AND sc.score IS NOT NULL), '{}') AS scores,
      coalesce((SELECT json_object_agg(sc.student_id, sc.comment) FROM assignment_scores sc WHERE sc.assignment_id = a.id AND sc.comment IS NOT NULL), '{}') AS comments
    FROM assignments a WHERE a.meeting_id = ${meetingId} AND a.subject_id = ${subjectId} AND a.name = ${GENERIC_ASSIGNMENT}
    ORDER BY a.id LIMIT 1`;
  return a
    ? { id: a.id as number, maxScore: a.max_score as number, scores: a.scores as Record<string, number>, comments: a.comments as Record<string, string> }
    : null;
}

// Saves the typed scores on the generic assignment (creating it, dated on the meeting, when there is a score and it
// doesn't exist yet). Comments a teacher added on it are kept. Recomputes the final grades (saveAssignment does).
export async function saveGenericScores(
  meeting: { id: number; semesterId: number; heldOn: string }, subjectId: number, userId: number, allowed: number[], scores: Map<number, number | null>,
) {
  let a = await genericAssignment(meeting.id, subjectId);
  if (!a) {
    if (![...scores.values()].some((v) => v !== null)) return;
    // The lock makes two first saves of the same week take turns, so only one generic assignment is ever created.
    await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(${meeting.id}, ${subjectId})`,
      sql`INSERT INTO assignments (academic_semester_id, subject_id, name, due_on, max_score, updated_by, meeting_id)
          SELECT ${meeting.semesterId}, ${subjectId}, ${GENERIC_ASSIGNMENT}, ${meeting.heldOn}, ${GENERIC_MAX}, ${userId}, ${meeting.id}
          WHERE NOT EXISTS (SELECT 1 FROM assignments WHERE meeting_id = ${meeting.id} AND subject_id = ${subjectId} AND name = ${GENERIC_ASSIGNMENT})`,
    ]);
    a = (await genericAssignment(meeting.id, subjectId))!;
  }
  const comments = new Map(Object.entries(a.comments).map(([k, v]) => [Number(k), v]));
  await saveAssignment(meeting.semesterId, subjectId, a.id, userId,
    { meetingId: meeting.id, name: GENERIC_ASSIGNMENT, dueOn: meeting.heldOn, maxScore: a.maxScore, scores, comments }, allowed);
}
