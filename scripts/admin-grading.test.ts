// Checks of admin grading (grades typed in from paper) against the real database. Test rows: years 2085–2100,
// @tchtest / @admtest people, "TchTest AG" subjects, "Agtest" students; all removed at the end, real rows untouched.
import assert from "node:assert/strict";
import { sql } from "../lib/db";
import { createAcademicSemester } from "../lib/academic-semester";
import { GENERIC_ASSIGNMENT, genericAssignment, saveGenericScores, semesterGradingTeachers, subjectTeachers, teacherMeetings } from "../lib/admin-grading";
import { insertMeeting, meetingPending, meetingStudents } from "../lib/class-work";
import { bindBatch, saveGrades } from "../lib/grading";
import { splitTotal } from "../lib/grading-shared";

const cleanup = async () => {
  await sql`DELETE FROM academic_semesters WHERE year >= 2085`;
  await sql`DELETE FROM students WHERE first_name = 'Agtest'`;
  await sql`DELETE FROM batches WHERE year >= 2085`;
  await sql`DELETE FROM teachers WHERE email LIKE '%-ag@tchtest.example.com'`;
  await sql`DELETE FROM users WHERE email LIKE '%-ag@tchtest.example.com' OR email = 'ag@admtest.example.com'`;
  await sql`DELETE FROM subjects WHERE name LIKE 'TchTest AG %'`;
};

(async () => {
  await cleanup();
  try {
    // a total split equally, to the cent, summing exactly to what was typed
    assert.deepEqual(splitTotal("87.33"), [21.84, 21.83, 21.83, 21.83]);
    assert.deepEqual(splitTotal("87"), [21.75, 21.75, 21.75, 21.75]);
    assert.deepEqual(splitTotal("100"), [25, 25, 25, 25]);
    assert.deepEqual(splitTotal(" 0 "), [0, 0, 0, 0]);
    assert.deepEqual(splitTotal("0.03"), [0.01, 0.01, 0.01, 0]);
    for (const bad of ["", "100.01", "87.333", "-1", "abc", "1e2", "1000"]) assert.equal(splitTotal(bad), null, bad);

    const [ada, bob] = (await sql`INSERT INTO teachers (full_name, date_of_birth, email) VALUES
      ('Ada Ag', '1980-01-01', 'ada-ag@tchtest.example.com'), ('Bob Ag', '1980-01-01', 'bob-ag@tchtest.example.com') RETURNING id`).map((r) => r.id as number);
    const [art] = (await sql`INSERT INTO subjects (name) VALUES ('TchTest AG Art') RETURNING id`).map((r) => r.id as number);
    const [b1] = (await sql`INSERT INTO batches (number, year, semester) VALUES (91, 2090, 2) RETURNING id`).map((r) => r.id as number);
    const [s1, s2] = (await sql`INSERT INTO students (first_name, last_name, date_of_birth, status, enrollment_date, batch_id) VALUES
      ('Agtest', 'Alpha', '2000-01-01', 'full_time', '2090-07-01', ${b1}), ('Agtest', 'Beta', '2000-01-01', 'audit', '2090-07-01', ${b1}) RETURNING id`).map((r) => r.id as number);
    const sem = await createAcademicSemester({ year: 2090, semester: 2, batchIds: [b1], teachers: [{ teacherId: ada, subjectIds: [art] }, { teacherId: bob, subjectIds: [art] }] });
    await bindBatch(sem, art, b1);
    const [admin] = await sql`INSERT INTO users (email, username) VALUES ('ag@admtest.example.com', 'Ag Admin') RETURNING id`;

    // the semester's teachers with their subjects
    const ts = await semesterGradingTeachers(sem);
    assert.deepEqual(ts.map((t) => [t.name, t.subjects.map((s) => [s.name, s.students]), t.meetings]), [["Ada Ag", [["TchTest AG Art", 2]], 0], ["Bob Ag", [["TchTest AG Art", 2]], 0]]);
    assert.deepEqual(await subjectTeachers(sem, art), ["Ada Ag", "Bob Ag"]);

    // final grades typed by an admin keep the comment a teacher wrote
    await saveGrades(sem, art, s1, null, { attendance: 20, assignments: null, participation: null, exams: null, comment: "Keep me" });
    await saveGrades(sem, art, s1, admin.id, { attendance: 21.84, assignments: 21.83, participation: 21.83, exams: 21.83, comment: null }, true);
    const [g1] = await sql`SELECT attendance, assignments, participation, exams, comment, updated_by FROM grades WHERE academic_semester_id = ${sem} AND subject_id = ${art} AND student_id = ${s1}`;
    assert.deepEqual([g1.attendance, g1.assignments, g1.participation, g1.exams, g1.comment, g1.updated_by], [21.84, 21.83, 21.83, 21.83, "Keep me", admin.id]);

    // weekly: no score typed and no generic assignment yet → nothing created
    const w1 = (await insertMeeting(ada, sem, { name: "Week #1", heldOn: "2090-08-03" }))!;
    const meeting = { id: w1, semesterId: sem, heldOn: "2090-08-03" };
    await saveGenericScores(meeting, art, admin.id, [s1, s2], new Map([[s1, null], [s2, null]]));
    assert.equal(await genericAssignment(w1, art), null);

    // the first score creates the week's generic assignment (100 points, dated on the meeting) and feeds the final grade
    await saveGenericScores(meeting, art, admin.id, [s1, s2], new Map([[s1, 80], [s2, null]]));
    const a = (await genericAssignment(w1, art))!;
    assert.deepEqual([a.maxScore, a.scores], [100, { [s1]: 80 }]);
    const [row] = await sql`SELECT name, due_on::text AS due_on, meeting_id FROM assignments WHERE id = ${a.id}`;
    assert.deepEqual([row.name, row.due_on, row.meeting_id], [GENERIC_ASSIGNMENT, "2090-08-03", w1]);
    const [g2] = await sql`SELECT assignments_avg FROM grades WHERE academic_semester_id = ${sem} AND subject_id = ${art} AND student_id = ${s2}`;
    assert.equal(g2?.assignments_avg ?? null, null, "Beta has no score yet");
    assert.equal((await meetingStudents(w1, sem, art)).find((s) => s.id === s1)!.marks.assignments, 80);

    // a later save reuses it; a teacher's comment on it is kept
    await sql`UPDATE assignment_scores SET comment = 'Nice' WHERE assignment_id = ${a.id} AND student_id = ${s1}`;
    await saveGenericScores(meeting, art, admin.id, [s1, s2], new Map([[s1, 90], [s2, 50]]));
    assert.equal((await sql`SELECT count(*)::int AS n FROM assignments WHERE meeting_id = ${w1}`)[0].n, 1);
    assert.deepEqual((await genericAssignment(w1, art))!.scores, { [s1]: 90, [s2]: 50 });
    assert.deepEqual((await genericAssignment(w1, art))!.comments, { [s1]: "Nice" });
    const [g3] = await sql`SELECT assignments_avg FROM grades WHERE academic_semester_id = ${sem} AND subject_id = ${art} AND student_id = ${s2}`;
    assert.equal(g3.assignments_avg, 12.5, "50% of 25");

    // the week shows on the teacher's list, and Pending work no longer counts the scored students
    assert.deepEqual((await teacherMeetings(ada, sem, art)).map((m) => [m.name, m.assignments]), [["Week #1", 1]]);
    assert.deepEqual((await meetingPending(ada, sem)).map((p) => p.assignments), [0]);
    assert.equal((await semesterGradingTeachers(sem)).find((t) => t.id === ada)!.meetings, 1);

    // two first saves of the same week at once still create only one generic assignment
    const w2 = (await insertMeeting(ada, sem, { name: "Week #2", heldOn: "2090-08-10" }))!;
    const meeting2 = { id: w2, semesterId: sem, heldOn: "2090-08-10" };
    await Promise.all([
      saveGenericScores(meeting2, art, admin.id, [s1, s2], new Map([[s1, 70], [s2, null]])),
      saveGenericScores(meeting2, art, admin.id, [s1, s2], new Map([[s1, 70], [s2, null]])),
    ]);
    assert.equal((await sql`SELECT count(*)::int AS n FROM assignments WHERE meeting_id = ${w2}`)[0].n, 1);
    assert.deepEqual((await genericAssignment(w2, art))!.scores, { [s1]: 70 });

    // a teacher's own assignment with the same name is never taken for the admin's one
    const w3 = (await insertMeeting(ada, sem, { name: "Week #3", heldOn: "2090-08-17" }))!;
    const [own] = await sql`INSERT INTO assignments (academic_semester_id, subject_id, name, due_on, max_score, meeting_id)
      VALUES (${sem}, ${art}, ${GENERIC_ASSIGNMENT}, '2090-08-17', 50, ${w3}) RETURNING id`;
    await sql`INSERT INTO assignment_scores (assignment_id, student_id, score) VALUES (${own.id}, ${s2}, 40)`;
    assert.equal(await genericAssignment(w3, art), null);
    await saveGenericScores({ id: w3, semesterId: sem, heldOn: "2090-08-17" }, art, admin.id, [s1, s2], new Map([[s1, 60], [s2, null]]));
    const g = (await genericAssignment(w3, art))!;
    assert.notEqual(g.id, own.id);
    assert.deepEqual([g.maxScore, g.scores], [100, { [s1]: 60 }]);
    assert.deepEqual((await sql`SELECT student_id, score FROM assignment_scores WHERE assignment_id = ${own.id}`).map((r) => [r.student_id, r.score]), [[s2, 40]]);

    console.log("all admin grading checks passed");
  } finally {
    await cleanup();
  }
})().catch((e) => {
  console.error("ADMIN GRADING CHECK FAILED:", e);
  process.exit(1);
});
