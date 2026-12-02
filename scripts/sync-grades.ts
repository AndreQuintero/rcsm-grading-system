// Recomputes every semester's final grades from class work, assignments and exams (lib/final-grades.ts). Run once
// after deploying the automatic grades; later writes keep them in step by themselves. Idempotent.
import { sql } from "../lib/db";
import { syncGrades } from "../lib/final-grades";

(async () => {
  const sems = await sql`SELECT id FROM academic_semesters ORDER BY id`;
  for (const s of sems) await syncGrades(s.id as number);
  const [r] = await sql`SELECT count(*)::int AS n FROM grades`;
  console.log(`synced ${sems.length} semester(s); ${r.n} grade row(s)`);
})().catch((e) => { console.error(e); process.exit(1); });
