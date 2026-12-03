import { sql } from "@/lib/db";
import { syncGrades } from "@/lib/final-grades";
import type { ExamInput, ExamKind } from "@/lib/exam-shared";

// Exams are keyed by semester + subject like assignments (every teacher of the subject shares them), with at most one
// midterm and one final (UNIQUE in the table). Callers check teaches(semester, subject, teacher) first. The students
// come from assignmentStudents (the ones the subject grades).

// How many exams each subject has in a semester (subjects with none are missing from the map).
export async function examCounts(semesterId: number): Promise<Map<number, number>> {
  const rows = await sql`SELECT subject_id, count(*)::int AS n FROM exams WHERE academic_semester_id = ${semesterId} GROUP BY subject_id`;
  return new Map(rows.map((r) => [r.subject_id as number, r.n as number]));
}

export type ExamRow = { id: number; kind: ExamKind; heldOn: string; maxScore: number; graded: number; avg: number | null };

// The subject's exams (midterm first), with how many students are scored and their average.
export async function listExams(semesterId: number, subjectId: number): Promise<ExamRow[]> {
  const rows = await sql`
    SELECT e.id, e.kind, e.held_on::text AS held_on, e.max_score, count(sc.score)::int AS graded, round(avg(sc.score), 1)::float AS avg
    FROM exams e LEFT JOIN exam_scores sc ON sc.exam_id = e.id
    WHERE e.academic_semester_id = ${semesterId} AND e.subject_id = ${subjectId}
    GROUP BY e.id ORDER BY e.kind = 'final', e.id`;
  return rows.map((r) => ({
    id: r.id as number, kind: r.kind as ExamKind, heldOn: r.held_on as string, maxScore: r.max_score as number,
    graded: r.graded as number, avg: (r.avg as number | null) ?? null,
  }));
}

// One exam of this semester + subject with its scores and comments; null when it isn't one of theirs.
export async function getExam(semesterId: number, subjectId: number, id: number) {
  const [e] = await sql`
    SELECT e.id, e.kind, e.held_on::text AS held_on, e.max_score,
      coalesce((SELECT json_object_agg(sc.student_id, sc.score) FROM exam_scores sc WHERE sc.exam_id = e.id AND sc.score IS NOT NULL), '{}') AS scores,
      coalesce((SELECT json_object_agg(sc.student_id, sc.comment) FROM exam_scores sc WHERE sc.exam_id = e.id AND sc.comment IS NOT NULL), '{}') AS comments
    FROM exams e WHERE e.id = ${id} AND e.academic_semester_id = ${semesterId} AND e.subject_id = ${subjectId}`;
  if (!e) return null;
  return {
    id: e.id as number, kind: e.kind as ExamKind, heldOn: e.held_on as string, maxScore: e.max_score as number,
    scores: e.scores as Record<string, number>, comments: e.comments as Record<string, string>,
  };
}

// The id of this semester + subject's exam of that kind (other than exceptId), or null when the kind is free.
export async function examTaken(semesterId: number, subjectId: number, kind: ExamKind, exceptId: number | null = null): Promise<number | null> {
  const [r] = await sql`SELECT id FROM exams WHERE academic_semester_id = ${semesterId} AND subject_id = ${subjectId} AND kind = ${kind}
    AND id IS DISTINCT FROM ${exceptId}::int`;
  return r ? (r.id as number) : null;
}

// Creates (id = null) or updates an exam with its scores + comments, as saveAssignment: only students in `allowed` are
// written (score or comment → both stored, neither → row removed), others' rows are kept. Returns the id, or null when
// the exam to update isn't one of this semester + subject. A kind already taken fails with unique violation 23505.
export async function saveExam(
  semesterId: number, subjectId: number, id: number | null, userId: number | null, input: ExamInput, allowed: number[],
): Promise<number | null> {
  const ids: number[] = [], scores: (number | null)[] = [], comments: (string | null)[] = [], blanks: number[] = [];
  for (const sid of allowed) {
    const score = input.scores.get(sid) ?? null, comment = input.comments.get(sid) ?? null;
    if (score === null && comment === null) blanks.push(sid);
    else { ids.push(sid); scores.push(score); comments.push(comment); }
  }
  if (id === null) {
    const [r] = await sql.query(
      `WITH e AS (
         INSERT INTO exams (academic_semester_id, subject_id, kind, held_on, max_score, updated_by)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
       ), s AS (
         INSERT INTO exam_scores (exam_id, student_id, score, comment)
         SELECT e.id, x.student_id, x.score, x.comment FROM e, unnest($7::int[], $8::int[], $9::text[]) AS x(student_id, score, comment)
       )
       SELECT id FROM e`,
      [semesterId, subjectId, input.kind, input.heldOn, input.maxScore, userId, ids, scores, comments],
    );
    await syncGrades(semesterId, subjectId);
    return r.id as number;
  }
  const [updated] = await sql.transaction([
    sql`UPDATE exams SET kind = ${input.kind}, held_on = ${input.heldOn}, max_score = ${input.maxScore}, updated_by = ${userId}, updated_at = now()
        WHERE id = ${id} AND academic_semester_id = ${semesterId} AND subject_id = ${subjectId} RETURNING id`,
    sql`DELETE FROM exam_scores sc USING exams e
        WHERE sc.exam_id = e.id AND e.id = ${id} AND e.academic_semester_id = ${semesterId} AND e.subject_id = ${subjectId}
          AND sc.student_id = ANY(${blanks}::int[])`,
    sql`INSERT INTO exam_scores (exam_id, student_id, score, comment)
        SELECT e.id, x.student_id, x.score, x.comment FROM exams e, unnest(${ids}::int[], ${scores}::int[], ${comments}::text[]) AS x(student_id, score, comment)
        WHERE e.id = ${id} AND e.academic_semester_id = ${semesterId} AND e.subject_id = ${subjectId}
        ON CONFLICT (exam_id, student_id) DO UPDATE SET score = EXCLUDED.score, comment = EXCLUDED.comment`,
  ]);
  await syncGrades(semesterId, subjectId);
  return updated.length ? id : null;
}

// Scores already saved above a new maximum for students no longer listed (listed ones are re-checked by parseExam).
export async function examScoresAbove(id: number, maxScore: number, keep: number[]): Promise<number> {
  const [r] = await sql`SELECT count(*)::int AS n FROM exam_scores
    WHERE exam_id = ${id} AND score > ${maxScore} AND NOT (student_id = ANY(${keep}::int[]))`;
  return r.n as number;
}

export async function deleteExam(semesterId: number, subjectId: number, id: number): Promise<void> {
  await sql`DELETE FROM exams WHERE id = ${id} AND academic_semester_id = ${semesterId} AND subject_id = ${subjectId}`;
  await syncGrades(semesterId, subjectId);
}

export type StudentExam = { id: number; kind: ExamKind; heldOn: string; maxScore: number; score: number | null; comment: string | null };

// One student's midterm and final of this semester + subject (midterm first): their score and comment, null when none.
export async function studentExams(semesterId: number, subjectId: number, studentId: number): Promise<StudentExam[]> {
  const rows = await sql`
    SELECT e.id, e.kind, e.held_on::text AS held_on, e.max_score, sc.score, sc.comment
    FROM exams e LEFT JOIN exam_scores sc ON sc.exam_id = e.id AND sc.student_id = ${studentId}
    WHERE e.academic_semester_id = ${semesterId} AND e.subject_id = ${subjectId}
    ORDER BY e.kind = 'final', e.id`;
  return rows.map((r) => ({
    id: r.id as number, kind: r.kind as ExamKind, heldOn: r.held_on as string, maxScore: r.max_score as number,
    score: (r.score as number | null) ?? null, comment: (r.comment as string | null) ?? null,
  }));
}
