// Checks of the Student status screen (semester statuses, internship, graduation) and the Graduated status against the
// real database. Test rows: years 2085+, "Statustest" students (@stutest), "TchTest Status" subjects; removed at the end.
import assert from "node:assert/strict";
import { sql } from "../lib/db";
import { batchLabel, eligibleStudents } from "../lib/batch";
import { gradedStudents } from "../lib/grading";
import { insertStudent } from "../lib/student-queries";
import { studentSemesters } from "../lib/student-records";
import { setGraduated, setInternship, setWithdrawal, studentStatusList } from "../lib/student-status";
import { graduationBlocker, internshipStatus, semesterStart, semesterStatus } from "../lib/student-status-shared";

const cleanup = async () => {
  await sql`DELETE FROM academic_semesters WHERE year >= 2085`;
  await sql`DELETE FROM students WHERE first_name = 'Statustest'`;
  await sql`DELETE FROM batches WHERE year >= 2085`;
  await sql`DELETE FROM subjects WHERE name LIKE 'TchTest Status%'`;
  await sql`DELETE FROM users WHERE email LIKE '%@stutest.example.com'`;
  await sql`DELETE FROM auth_audit WHERE email LIKE '%@stutest.example.com'`;
};
const ids = async (q: ReturnType<typeof sql>) => (await q).map((r) => r.id as number);
const one = async (id: number) => (await studentStatusList({ name: "statustest" })).students.find((s) => s.id === id)!;

(async () => {
  // pure rules, with "today" injected
  const sem = (year: number, semester: number, subjects: number, fullyGraded: number, withdrawn = false) => ({ year, semester, subjects, fullyGraded, withdrawn });
  assert.equal(semesterStatus(sem(2026, 1, 3, 3), "2026-12-11"), "completed");
  assert.equal(semesterStatus(sem(2026, 2, 3, 2), "2026-12-11"), "in_progress", "current, not fully graded");
  assert.equal(semesterStatus(sem(2027, 1, 0, 0), "2026-12-11"), "in_progress", "future");
  assert.equal(semesterStatus(sem(2026, 1, 3, 2), "2026-12-11"), "not_completed", "ended, not fully graded");
  assert.equal(semesterStatus(sem(2026, 1, 0, 0), "2026-12-11"), "not_completed", "ended, no subjects");
  assert.equal(semesterStatus(sem(2026, 1, 3, 3, true), "2026-12-11"), "withdrawal", "the admin's withdrawal wins");
  assert.equal(semesterStatus(sem(2026, 2, 1, 0), "2026-06-01"), "in_progress", "June 1 is the 2nd semester");
  assert.deepEqual([semesterStart({ year: 2026, semester: 1 }), semesterStart({ year: 2026, semester: 2 })], ["2026-01-01", "2026-06-01"]);
  assert.equal(internshipStatus(3, "completed"), "not_completed", "locked below 4 semesters");
  assert.equal(internshipStatus(4, "completed"), "completed");
  assert.equal(internshipStatus(4, null), "not_completed");
  assert.equal(graduationBlocker(4, "completed"), null);
  assert.match(graduationBlocker(2, "completed")!, /4 completed semesters \(2 so far\)/);
  assert.match(graduationBlocker(4, "in_progress")!, /internship/);

  await cleanup();
  try {
    const [b1, b2] = await ids(sql`INSERT INTO batches (number, year, semester) VALUES (1, 2085, 2), (2, 2087, 1) RETURNING id`);
    const [amy, ben] = await ids(sql`INSERT INTO students (first_name, last_name, email, date_of_birth, status, enrollment_date, batch_id) VALUES
      ('Statustest', 'Amy', 'amy@stutest.example.com', '2000-01-01', 'audit', '2085-08-01', ${b1}),
      ('Statustest', 'Ben', 'ben@stutest.example.com', '2000-01-01', 'full_time', '2085-08-01', ${b1}) RETURNING id`);
    const [subj] = await ids(sql`INSERT INTO subjects (name) VALUES ('TchTest Status Worship') RETURNING id`);
    // five semesters of b1 (all in the future, so not fully graded = in progress), the subject bound in each
    const sems = await ids(sql`INSERT INTO academic_semesters (year, semester) VALUES (2090, 1), (2090, 2), (2091, 1), (2091, 2), (2092, 1) RETURNING id`);
    for (const s of sems) {
      await sql`INSERT INTO academic_semester_batches VALUES (${s}, ${b1})`;
      await sql`INSERT INTO subject_batches VALUES (${s}, ${subj}, ${b1})`;
    }
    const grade = (s: number, st: number, exams: number | null = 20) =>
      sql`INSERT INTO grades (academic_semester_id, subject_id, student_id, attendance, assignments, participation, exams)
          VALUES (${s}, ${subj}, ${st}, 20, 20, 20, ${exams})`;
    await grade(sems[0], amy); await grade(sems[1], amy); await grade(sems[2], amy, null); // 3rd: one grade missing

    let a = await one(amy);
    assert.deepEqual(a.semesters.map((x) => x.status), ["completed", "completed", "in_progress", "in_progress", "in_progress"]);
    assert.equal(a.semesters[0].start, "2090-01-01");
    assert.equal(a.completed, 2);
    assert.deepEqual(a.internship, { on: null, status: "not_completed", locked: true });
    assert.equal(a.canGraduate, false);

    // the internship (date and status) is refused while locked, and shows no date
    assert.match((await setInternship(amy, "2093-03-01", "completed"))!, /4 completed semesters/);
    assert.match((await setInternship(amy, "2093-03-01", "not_completed"))!, /4 completed semesters/);
    await sql`UPDATE students SET internship_on = '2093-03-01' WHERE id = ${amy}`; // e.g. set before a withdrawal
    assert.equal((await one(amy)).internship.on, null);
    assert.match((await setGraduated(amy, true))!, /4 completed semesters/);

    // 4 completed → internship unlocked → graduation
    await sql`UPDATE grades SET exams = 20 WHERE student_id = ${amy}`;
    await grade(sems[3], amy);
    a = await one(amy);
    assert.equal(a.completed, 4);
    assert.equal(a.internship.locked, false);
    assert.match((await setGraduated(amy, true))!, /internship/);
    assert.equal(await setInternship(amy, "2093-03-01", "completed"), null);
    assert.equal(await setGraduated(amy, true), null);
    let [row] = await sql`SELECT status, graduated_on, status_before_graduation FROM students WHERE id = ${amy}`;
    assert.equal(row.status, "graduated");
    assert.equal(row.status_before_graduation, "audit");
    assert.ok(row.graduated_on);
    assert.ok((await studentSemesters(amy))!.graduatedOn, "the record head carries the graduation");
    assert.equal((await studentStatusList({ name: "statustest" })).stats.graduated, 1);

    // graduated students leave current classes and the batch form; records stay
    const graded = await sql.query(`SELECT id FROM (${gradedStudents()}) g`, [sems[4], subj]);
    assert.ok(!graded.some((r) => r.id === amy) && graded.some((r) => r.id === ben), "graduated left out of grading lists");
    await sql`UPDATE students SET batch_id = NULL WHERE id = ${amy}`;
    assert.ok(!(await eligibleStudents()).some((s) => s.id === amy), "a graduated student can't join a batch");
    assert.equal((await one(amy)).semesters.length, 4, "graded semesters stay after leaving the batch");

    // undo restores the earlier status; graduating again and re-enrolling keeps the badge
    assert.equal(await setGraduated(amy, false), null);
    [row] = await sql`SELECT status, graduated_on FROM students WHERE id = ${amy}`;
    assert.deepEqual([row.status, row.graduated_on], ["audit", null]);
    assert.equal(await setGraduated(amy, true), null);
    await sql`UPDATE students SET status = 'audit' WHERE id = ${amy}`; // enrolls again as audit (student form)
    assert.ok((await one(amy)).graduatedOn, "badge kept after re-enrolling");

    // withdrawal: only for the student's semesters; it stays listed after a batch change
    assert.match((await setWithdrawal(ben, 2147483000, true))!, /not one of the student's/);
    assert.equal(await setWithdrawal(ben, sems[0], true), null);
    [row] = await sql`SELECT status, status_before_withdrawal FROM students WHERE id = ${ben}`;
    assert.deepEqual([row.status, row.status_before_withdrawal], ["inactive", "full_time"], "a withdrawal sets the student inactive");
    await sql`UPDATE students SET batch_id = ${b2} WHERE id = ${ben}`;
    let b = await one(ben);
    assert.deepEqual(b.semesters.map((x) => [x.id, x.status]), [[sems[0], "withdrawal"]]);
    assert.equal(b.semesters.length, 1);
    assert.equal(await setWithdrawal(ben, sems[0], false), null);
    b = await one(ben);
    assert.equal(b.semesters.length, 0, "without the mark (and no grades) the old batch's semester is gone");
    [row] = await sql`SELECT status, status_before_withdrawal FROM students WHERE id = ${ben}`;
    assert.deepEqual([row.status, row.status_before_withdrawal], ["full_time", null], "removing the mark restores the status");
    await sql`UPDATE students SET status = 'graduated' WHERE id = ${amy}`;
    assert.match((await setWithdrawal(amy, (await one(amy)).semesters[0].id, true))!, /graduated/, "graduated: no withdrawal");

    // Timothy: completes his 1st semester in batch A, withdraws in the 2nd, comes back years later into batch C at
    // its 2nd semester and finishes: 5 semesters, each with the batch he took it in
    const [b3] = await ids(sql`INSERT INTO batches (number, year, semester) VALUES (3, 2093, 1) RETURNING id`);
    const cs = await ids(sql`INSERT INTO academic_semesters (year, semester) VALUES (2093, 1), (2093, 2), (2094, 1), (2094, 2) RETURNING id`);
    for (const s of cs) {
      await sql`INSERT INTO academic_semester_batches VALUES (${s}, ${b3})`;
      await sql`INSERT INTO subject_batches VALUES (${s}, ${subj}, ${b3})`;
    }
    const [tim] = await ids(sql`INSERT INTO students (first_name, last_name, email, date_of_birth, status, enrollment_date, batch_id) VALUES
      ('Statustest', 'Timothy', 'tim@stutest.example.com', '2000-01-01', 'full_time', '2085-08-01', ${b1}) RETURNING id`);
    await grade(sems[0], tim);
    assert.equal(await setWithdrawal(tim, sems[1], true), null);
    let t = await one(tim);
    assert.equal(t.status, "inactive");
    assert.deepEqual(t.semesters.map((x) => [x.id, x.status]), [[sems[0], "completed"], [sems[1], "withdrawal"]],
      "the batch's semesters after the withdrawal are no longer his");
    const [lblA] = await sql`SELECT number, year, semester FROM batches WHERE id = ${b1}`;
    const [lblC] = await sql`SELECT number, year, semester FROM batches WHERE id = ${b3}`;
    const A = batchLabel(lblA as never), C = batchLabel(lblC as never);
    assert.deepEqual(t.semesters.map((x) => x.batch), [A, A]);

    // back: the admin reactivates him and puts him in batch C (the trigger dates the join; here moved to C's 2nd semester)
    await sql`UPDATE students SET batch_id = ${b3}, status = 'full_time' WHERE id = ${tim}`;
    const [hist] = await sql`SELECT batch_id, left_on FROM student_batch_history WHERE student_id = ${tim}`;
    assert.equal(hist.batch_id, b1, "the old batch is kept in the history");
    assert.ok(hist.left_on);
    await sql`UPDATE students SET batch_joined_on = '2093-07-01' WHERE id = ${tim}`;
    for (const s of cs.slice(1)) await grade(s, tim);
    t = await one(tim);
    assert.deepEqual(t.semesters.map((x) => x.id), [sems[0], sems[1], cs[1], cs[2], cs[3]], "C's 1st semester (before he came back) is left out");
    assert.deepEqual(t.semesters.map((x) => x.status), ["completed", "withdrawal", "completed", "completed", "completed"]);
    assert.deepEqual(t.semesters.map((x) => x.batch), [A, A, C, C, C]);
    assert.equal(t.completed, 4);
    assert.equal(t.internship.locked, false);
    // two withdrawals in this stint: removing one keeps him inactive, removing the last restores him
    assert.equal(await setWithdrawal(tim, cs[2], true), null);
    assert.equal(await setWithdrawal(tim, cs[3], true), null);
    assert.equal(await setWithdrawal(tim, cs[3], false), null);
    assert.equal((await one(tim)).status, "inactive", "another withdrawal of this stint remains");
    assert.equal(await setWithdrawal(tim, cs[2], false), null);
    assert.equal((await one(tim)).status, "full_time", "the old mark from before his return doesn't block it");
    // removing the old mark while he's active leaves his status alone
    assert.equal(await setWithdrawal(tim, sems[1], false), null);
    assert.equal((await one(tim)).status, "full_time");

    // filters
    assert.deepEqual((await studentStatusList({ name: "statustest", batch: String(b2) })).students.map((s) => s.id), [ben]);
    assert.deepEqual((await studentStatusList({ name: "statustest", batch: "none" })).students.map((s) => s.id), [amy]);

    // graduated can't be chosen when registering
    const fd = new FormData();
    for (const [k, v] of Object.entries({ firstName: "Statustest", lastName: "Cid", email: "cid@stutest.example.com", dateOfBirth: "2000-01-01", status: "graduated", enrollmentDate: "2086-02-01" })) fd.set(k, v);
    assert.match((await insertStudent(fd)).errors?.status ?? "", /Student status screen/);

    console.log("student-status: all checks passed");
  } finally {
    await cleanup();
  }
})();
