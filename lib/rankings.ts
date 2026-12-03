import { batchLabel } from "@/lib/batch";
import { sql } from "@/lib/db";
import { rankStudents } from "@/lib/dashboard";
import { GRADE_TYPES, type GradeKey, type Grades } from "@/lib/grading-shared";

export type RankingStudent = {
  id: number; name: string; hasPhoto: boolean; subjects: number; semesters: number;
  score: number; // average total (out of 100) over the subjects graded
  types: Grades; // average of each final grade (out of 25) where given
  batchId: number | null; batch: string | null;
};

// The admin rankings, by the final grades: every student who is not inactive and has ≥ 1 final grade counted.
// { semesterId }: that semester's grades only (null = every semester). { batchIds }: the students of those batches,
// with every grade they have, whatever the semester. Score = the average of their subject totals, like the
// dashboard's "Top students" (2 decimals cut off). Grouped by the student's batch (newest first, "No batch" last),
// each group ranked with dense places; `best` holds the top 5 overall and per grade type for the charts.
export async function rankings(by: { semesterId: number | null } | { batchIds: number[] }) {
  const semesterId = "semesterId" in by ? by.semesterId : null;
  const batchIds = "batchIds" in by ? by.batchIds : null;
  const rows = await sql.query(
    `SELECT st.id, concat_ws(' ', st.first_name, st.middle_name, st.last_name) AS name, st.photo IS NOT NULL AS has_photo,
       b.id AS batch_id, b.number, b.year, b.semester,
       count(*)::int AS subjects, count(DISTINCT g.academic_semester_id)::int AS semesters,
       trunc(avg(coalesce(g.attendance, 0) + coalesce(g.assignments, 0) + coalesce(g.participation, 0) + coalesce(g.exams, 0)), 2)::float AS score,
       ${GRADE_TYPES.map((t) => `trunc(avg(g.${t.key}), 2)::float AS ${t.key}`).join(", ")}
     FROM grades g
     JOIN students st ON st.id = g.student_id AND st.status <> 'inactive'
     LEFT JOIN batches b ON b.id = st.batch_id
     WHERE ($1::int IS NULL OR g.academic_semester_id = $1)
       AND ($2::int[] IS NULL OR st.batch_id = ANY($2::int[]))
       AND num_nonnulls(g.attendance, g.assignments, g.participation, g.exams) > 0
     GROUP BY st.id, b.id
     ORDER BY b.year DESC NULLS LAST, b.semester DESC, b.number DESC`,
    [semesterId, batchIds],
  );
  const students = rows.map((r): RankingStudent => ({
    id: r.id, name: r.name, hasPhoto: r.has_photo, subjects: r.subjects, semesters: r.semesters, score: r.score,
    types: Object.fromEntries(GRADE_TYPES.map((t) => [t.key, r[t.key]])) as Grades,
    batchId: r.batch_id,
    batch: r.batch_id === null ? null : batchLabel(r as { number: number; year: number; semester: number }),
  }));

  const groups = new Map<number | null, RankingStudent[]>();
  for (const s of students) groups.set(s.batchId, [...(groups.get(s.batchId) ?? []), s]);
  const batches = [...groups.values()].map((list) => ({
    id: list[0].batchId, label: list[0].batch ?? "No batch", students: rankStudents(list, Infinity),
  }));

  const best = {
    overall: rankStudents(students),
    ...Object.fromEntries(GRADE_TYPES.map((t) => [
      t.key,
      rankStudents(students.filter((s) => s.types[t.key] !== null).map((s) => ({ ...s, score: s.types[t.key]! }))),
    ])),
  } as Record<"overall" | GradeKey, (RankingStudent & { place: number })[]>;

  return { batches, best, students: students.length };
}

// Every batch, newest first, for the "By batch" picker.
export async function rankingBatches() {
  const rows = await sql`SELECT id, number, year, semester FROM batches ORDER BY year DESC, semester DESC, number DESC`;
  return rows.map((b) => ({ id: b.id as number, name: batchLabel(b as { number: number; year: number; semester: number }) }));
}
