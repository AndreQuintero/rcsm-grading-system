import { sql } from "@/lib/db";

// The final grades (0–25 each) are no longer typed: they are worked out from the class work, assignments and exams of
// the semester + subject and stored in `grades`, so every page that reads grades (records, dashboard, home) keeps
// working. Each value is the student's % × 25 with 2 decimals, cut off (22.6565… → 22.65, never rounded up); NULL when there is nothing to grade yet:
//   attendance    = (present + late) / (present + late + absent) over every weekly meeting (any teacher's), excused left out
//   assignments   = mean over the weekly meetings of the % of points earned in that meeting's assignments (scored ones only)
//   participation = mean of the weekly participation scores (0–100)
//   exams         = mean of the % earned in the midterm and the final (scored ones only)
// These averages go to the *_avg columns; the final grade (the column every page reads) follows its average unless the
// teacher set a different one (its type is in `edited`). The comment is kept. Called after every write that changes a source.
// trunc(round(x, 10), 2) = 2 decimals cut off; rounding to 10 places first drops division noise (3 × 0.333… must give 1).
export const FINAL_GRADES_SQL = `
  WITH marks AS (
    SELECT mk.subject_id, mk.student_id, mk.attendance, mk.participation
    FROM class_meeting_marks mk JOIN class_meetings m ON m.id = mk.meeting_id
    WHERE m.academic_semester_id = $1 AND ($2::int IS NULL OR mk.subject_id = $2)
  ), att AS (
    SELECT subject_id, student_id,
      trunc(round(25.0 * count(*) FILTER (WHERE attendance IN ('present', 'late'))
        / nullif(count(*) FILTER (WHERE attendance IN ('present', 'late', 'absent')), 0), 10), 2) AS v
    FROM marks GROUP BY 1, 2
  ), par AS (
    SELECT subject_id, student_id, trunc(round(avg(participation) / 4, 10), 2) AS v FROM marks GROUP BY 1, 2
  ), week AS (
    SELECT a.subject_id, sc.student_id, a.meeting_id, sum(sc.score)::numeric / sum(a.max_score) AS pct
    FROM assignments a JOIN assignment_scores sc ON sc.assignment_id = a.id AND sc.score IS NOT NULL
    WHERE a.academic_semester_id = $1 AND ($2::int IS NULL OR a.subject_id = $2)
    GROUP BY 1, 2, 3
  ), asg AS (
    SELECT subject_id, student_id, trunc(round(25 * avg(pct), 10), 2) AS v FROM week GROUP BY 1, 2
  ), ex AS (
    SELECT e.subject_id, sc.student_id, trunc(round(25 * avg(sc.score::numeric / e.max_score), 10), 2) AS v
    FROM exams e JOIN exam_scores sc ON sc.exam_id = e.id AND sc.score IS NOT NULL
    WHERE e.academic_semester_id = $1 AND ($2::int IS NULL OR e.subject_id = $2)
    GROUP BY 1, 2
  ), keys AS (
    SELECT subject_id, student_id FROM att UNION SELECT subject_id, student_id FROM par
    UNION SELECT subject_id, student_id FROM asg UNION SELECT subject_id, student_id FROM ex
    UNION SELECT subject_id, student_id FROM grades WHERE academic_semester_id = $1 AND ($2::int IS NULL OR subject_id = $2)
  )
  INSERT INTO grades (academic_semester_id, subject_id, student_id, attendance, assignments, participation, exams,
    attendance_avg, assignments_avg, participation_avg, exams_avg)
  SELECT $1, k.subject_id, k.student_id, att.v, asg.v, par.v, ex.v, att.v, asg.v, par.v, ex.v
  FROM keys k
  LEFT JOIN att USING (subject_id, student_id) LEFT JOIN par USING (subject_id, student_id)
  LEFT JOIN asg USING (subject_id, student_id) LEFT JOIN ex USING (subject_id, student_id)
  ON CONFLICT (academic_semester_id, subject_id, student_id) DO UPDATE SET
    attendance_avg = EXCLUDED.attendance_avg, assignments_avg = EXCLUDED.assignments_avg,
    participation_avg = EXCLUDED.participation_avg, exams_avg = EXCLUDED.exams_avg,
    attendance = CASE WHEN 'attendance' = ANY(grades.edited) THEN grades.attendance ELSE EXCLUDED.attendance_avg END,
    assignments = CASE WHEN 'assignments' = ANY(grades.edited) THEN grades.assignments ELSE EXCLUDED.assignments_avg END,
    participation = CASE WHEN 'participation' = ANY(grades.edited) THEN grades.participation ELSE EXCLUDED.participation_avg END,
    exams = CASE WHEN 'exams' = ANY(grades.edited) THEN grades.exams ELSE EXCLUDED.exams_avg END`;

// Recomputes the final grades of one subject in a semester, or of every subject when subjectId is null.
export async function syncGrades(semesterId: number, subjectId: number | null = null): Promise<void> {
  await sql.query(FINAL_GRADES_SQL, [semesterId, subjectId]);
}

// The same for the semester of a weekly meeting.
export async function syncMeetingGrades(meetingId: number, subjectId: number | null): Promise<void> {
  const [m] = await sql`SELECT academic_semester_id FROM class_meetings WHERE id = ${meetingId}`;
  if (m) await syncGrades(m.academic_semester_id as number, subjectId);
}
