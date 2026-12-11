import { sql } from "@/lib/db";
import { batchLabel } from "@/lib/batch";
import { periodKey } from "@/lib/dashboard";
import { syncUserFromRoleTables } from "@/lib/auth/sync";
import { STUDENT_ROWS, STUDENT_SEMESTERS } from "@/lib/student-records";
import {
  canGraduate, GRADUATION_SEMESTERS, internshipStatus, isInternshipStatus, semesterStart, semesterStatus, type Progress,
} from "@/lib/student-status-shared";

// Admin "Student status" screen. Every caller checks requireRole("admin").
export const STUDENT_STATUS_PAGE_SIZE = 10;

const at = (sqlText: string) => sqlText.replaceAll("$1", "st.id");

export type StatusSemester = { id: number; year: number; semester: number; start: string; status: Progress; withdrawn: boolean };
export type StatusStudent = Awaited<ReturnType<typeof loadStudents>>[number];

// The students (inactive and graduated included) with each of their semesters' status, completed count, internship
// and graduation. batch: an id, or "none" for students without a batch. id: just that student.
async function loadStudents({ name = "", batch = "", id = null }: { name?: string; batch?: string; id?: number | null }) {
  const batchId = /^\d+$/.test(batch) ? Number(batch) : null;
  const rows = await sql.query(
    `SELECT st.id, concat_ws(' ', st.first_name, st.middle_name, st.last_name) AS name, st.email, st.status,
       st.photo IS NOT NULL AS has_photo, b.number, b.year, b.semester,
       st.graduated_on::text, st.internship_on::text, st.internship_status,
       coalesce((SELECT json_agg(json_build_object('id', a.id, 'year', a.year, 'semester', a.semester,
           'withdrawn', EXISTS (SELECT 1 FROM student_withdrawals w WHERE w.student_id = st.id AND w.academic_semester_id = a.id),
           'subjects', (SELECT count(*) FROM (${at(STUDENT_ROWS)}) r WHERE r.sem = a.id),
           'fullyGraded', (SELECT count(*) FROM (${at(STUDENT_ROWS)}) r JOIN grades g
              ON g.academic_semester_id = r.sem AND g.subject_id = r.subj AND g.student_id = st.id
            WHERE r.sem = a.id AND num_nonnulls(g.attendance, g.assignments, g.participation, g.exams) = 4)))
         FROM academic_semesters a WHERE a.id IN (${at(STUDENT_SEMESTERS)})), '[]') AS semesters
     FROM students st LEFT JOIN batches b ON b.id = st.batch_id
     WHERE ($1 = '' OR concat_ws(' ', st.first_name, st.middle_name, st.last_name) ILIKE '%' || $1 || '%')
       AND ($2 <> 'none' OR st.batch_id IS NULL)
       AND ($3::int IS NULL OR st.batch_id = $3)
       AND ($4::int IS NULL OR st.id = $4)
     ORDER BY st.last_name, st.first_name, st.id`,
    [name, batch, batchId, id],
  );
  return rows.map((r) => {
    const semesters: StatusSemester[] = (r.semesters as { id: number; year: number; semester: number; withdrawn: boolean; subjects: number; fullyGraded: number }[])
      .sort((a, b) => periodKey(a) - periodKey(b))
      .map((s) => ({ id: s.id, year: s.year, semester: s.semester, start: semesterStart(s), status: semesterStatus(s), withdrawn: s.withdrawn }));
    const completed = semesters.filter((s) => s.status === "completed").length;
    const internship = internshipStatus(completed, r.internship_status as string | null);
    return {
      id: r.id as number, name: r.name as string, email: (r.email as string) ?? null, status: r.status as string,
      hasPhoto: r.has_photo as boolean,
      batch: r.number === null ? null : batchLabel(r as { number: number; year: number; semester: number }),
      semesters, completed,
      internship: { on: (r.internship_on as string) ?? null, status: internship, locked: completed < GRADUATION_SEMESTERS },
      graduatedOn: (r.graduated_on as string) ?? null,
      canGraduate: canGraduate(completed, internship),
    };
  });
}

// shortcut: computes every filtered student in one pass and pages in JS, fine for a school; paginate in SQL past a few thousand students
export async function studentStatusList({ name = "", batch = "", page = 1 }: { name?: string; batch?: string; page?: number }) {
  const all = await loadStudents({ name, batch });
  return {
    students: all.slice((page - 1) * STUDENT_STATUS_PAGE_SIZE, page * STUDENT_STATUS_PAGE_SIZE),
    total: all.length,
    stats: {
      graduated: all.filter((s) => s.graduatedOn).length,
      ready: all.filter((s) => s.completed >= GRADUATION_SEMESTERS).length,
    },
  };
}

const oneStudent = async (id: number) => (await loadStudents({ id }))[0] ?? null;

// Marks (or clears) a withdrawal for one of the student's semesters. Returns an error message, or null.
export async function setWithdrawal(studentId: number, semesterId: number, on: boolean): Promise<string | null> {
  const s = await oneStudent(studentId);
  if (!s) return "This student no longer exists.";
  if (!s.semesters.some((x) => x.id === semesterId)) return "This semester is not one of the student's.";
  if (on) await sql`INSERT INTO student_withdrawals (student_id, academic_semester_id) VALUES (${studentId}, ${semesterId}) ON CONFLICT DO NOTHING`;
  else await sql`DELETE FROM student_withdrawals WHERE student_id = ${studentId} AND academic_semester_id = ${semesterId}`;
  return null;
}

// Saves the internship date (any time) and status (only once the required semesters are completed).
export async function setInternship(studentId: number, on: string | null, status: string): Promise<string | null> {
  if (!isInternshipStatus(status)) return "Choose an internship status.";
  const s = await oneStudent(studentId);
  if (!s) return "This student no longer exists.";
  if (s.internship.locked && status !== "not_completed")
    return `The internship can be marked only after ${GRADUATION_SEMESTERS} completed semesters.`;
  const stored = status === "not_completed" ? null : status;
  // while locked the stored status is left alone, so a semester un-withdrawn later brings it back
  await sql`UPDATE students SET internship_on = ${on}::date,
      internship_status = CASE WHEN ${s.internship.locked}::boolean THEN internship_status ELSE ${stored}::text END
    WHERE id = ${studentId}`;
  return null;
}

// Graduates the student (status Graduated, date kept for the badge) or undoes it (the earlier status comes back).
export async function setGraduated(studentId: number, on: boolean): Promise<string | null> {
  const s = await oneStudent(studentId);
  if (!s) return "This student no longer exists.";
  if (on) {
    if (s.graduatedOn) return null;
    if (!s.canGraduate) return `A student graduates after ${GRADUATION_SEMESTERS} completed semesters and a completed internship.`;
    await sql`UPDATE students SET graduated_on = current_date,
        status_before_graduation = CASE WHEN status = 'graduated' THEN status_before_graduation ELSE status END,
        status = 'graduated'
      WHERE id = ${studentId}`;
  } else {
    await sql`UPDATE students SET graduated_on = NULL,
        status = CASE WHEN status = 'graduated' THEN coalesce(status_before_graduation, 'full_time') ELSE status END,
        status_before_graduation = NULL
      WHERE id = ${studentId}`;
  }
  if (s.email) await syncUserFromRoleTables(s.email);
  return null;
}
