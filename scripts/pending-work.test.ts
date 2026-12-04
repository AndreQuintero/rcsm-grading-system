// Checks of the admin "Pending work" data. Test rows: years 2085+, "Pendtest" students, "TchTest" subjects, @tchtest teachers
// (inserted directly, so no sign-in accounts are made); all removed at the end.
import assert from "node:assert/strict";
import { sql } from "../lib/db";
import { semesterPending } from "../lib/pending-work";

const cleanup = async () => {
  await sql`DELETE FROM academic_semesters WHERE year >= 2085`; // cascades meetings, marks, links, grades
  await sql`DELETE FROM students WHERE first_name = 'Pendtest'`;
  await sql`DELETE FROM batches WHERE year >= 2085`;
  await sql`DELETE FROM subjects WHERE name LIKE 'TchTest %'`;
  await sql`DELETE FROM teachers WHERE email LIKE '%@tchtest.example.com'`;
};

(async () => {
  await cleanup();
  try {
    const [b] = await sql`INSERT INTO batches (number, year, semester) VALUES (8, 2088, 1) RETURNING id`;
    const add = (last: string) =>
      sql`INSERT INTO students (first_name, last_name, date_of_birth, status, enrollment_date, batch_id)
          VALUES ('Pendtest', ${last}, '2000-01-01', 'full_time', '2088-08-01', ${b.id}) RETURNING id`.then((r) => r[0].id as number);
    const ann = await add("Ann"), bob = await add("Bob");
    const [p1, p2] = await sql`INSERT INTO subjects (name) VALUES ('TchTest P1'), ('TchTest P2') RETURNING id`;
    const [t1, t2] = await sql`INSERT INTO teachers (full_name, date_of_birth, email) VALUES
      ('Pend Zed', '1980-01-01', 'zed@tchtest.example.com'), ('Pend Amy', '1980-01-01', 'amy@tchtest.example.com') RETURNING id`;
    const [a] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2095, 1) RETURNING id`;
    const [empty] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2096, 1) RETURNING id`;
    await sql`INSERT INTO academic_semester_batches VALUES (${a.id}, ${b.id})`;
    await sql`INSERT INTO academic_semester_teacher_subjects VALUES (${a.id}, ${t1.id}, ${p1.id}), (${a.id}, ${t1.id}, ${p2.id}), (${a.id}, ${t2.id}, ${p1.id})`;
    await sql`INSERT INTO subject_batches VALUES (${a.id}, ${p1.id}, ${b.id})`; // P2 has no batch
    await sql`INSERT INTO grades (academic_semester_id, subject_id, student_id, attendance, assignments, participation, exams) VALUES
      (${a.id}, ${p1.id}, ${ann}, 25, 25, 25, 25), (${a.id}, ${p1.id}, ${bob}, 20, NULL, NULL, NULL)`;
    const [m] = await sql`INSERT INTO class_meetings (teacher_id, academic_semester_id, name, held_on) VALUES (${t1.id}, ${a.id}, 'Week 1', '2095-06-10') RETURNING id`;
    await sql`INSERT INTO class_meeting_marks (meeting_id, subject_id, student_id, attendance, participation) VALUES (${m.id}, ${p1.id}, ${ann}, 'present', 80)`;

    const r = await semesterPending(a.id);
    assert.deepEqual(r.map((t) => [t.name, t.pending]), [["Pend Zed", 3], ["Pend Amy", 1]], "most pending first");
    const [zed, amy] = r;
    assert.deepEqual([zed.email, zed.hasPhoto, typeof zed.age], ["zed@tchtest.example.com", false, "number"]);
    const [zp1, zp2] = zed.subjects;
    assert.deepEqual([zp1.name, zp1.students, zp1.complete, zp1.pending], ["TchTest P1", 2, 1, 2]);
    assert.deepEqual(zp1.meetings.map((w) => [w.meeting, w.students, w.attendance, w.participation, w.assignments]), [["Week 1", 1, 1, 1, 0]], "Bob has no marks");
    assert.deepEqual([zp1.missing?.students, zp1.missing?.byType], [1, { attendance: 0, assignments: 1, participation: 1, exams: 1 }]);
    assert.deepEqual([zp2.name, zp2.batches, zp2.meetings, zp2.missing, zp2.pending], ["TchTest P2", 0, [], null, 1], "no batch = 1 item");
    assert.deepEqual([amy.subjects.length, amy.subjects[0].meetings, amy.subjects[0].missing?.students], [1, [], 1], "meetings are per teacher; final grades are shared");

    // everything done: a full mark sheet and grades leave nothing pending
    await sql`INSERT INTO class_meeting_marks (meeting_id, subject_id, student_id, attendance, participation) VALUES (${m.id}, ${p1.id}, ${bob}, 'late', 70)`;
    await sql`UPDATE grades SET assignments = 10, participation = 10, exams = 10 WHERE student_id = ${bob}`;
    await sql`INSERT INTO subject_batches VALUES (${a.id}, ${p2.id}, ${b.id})`;
    await sql`INSERT INTO grades (academic_semester_id, subject_id, student_id, attendance, assignments, participation, exams) VALUES
      (${a.id}, ${p2.id}, ${ann}, 1, 1, 1, 1), (${a.id}, ${p2.id}, ${bob}, 1, 1, 1, 1)`;
    // Zed's meeting covers all of his subjects, so P2 now needs its marks there too
    assert.deepEqual((await semesterPending(a.id))[0].subjects[1].meetings.map((w) => w.students), [2]);
    await sql`INSERT INTO class_meeting_marks (meeting_id, subject_id, student_id, attendance, participation) VALUES
      (${m.id}, ${p2.id}, ${ann}, 'absent', 0), (${m.id}, ${p2.id}, ${bob}, 'excused', 50)`;
    assert.deepEqual((await semesterPending(a.id)).map((t) => [t.name, t.pending]), [["Pend Amy", 0], ["Pend Zed", 0]], "then by name");
    assert.deepEqual(await semesterPending(empty.id), [], "a semester with no teachers");

    console.log("all pending work checks passed");
  } finally {
    await cleanup();
  }
})().catch((e) => {
  console.error("PENDING WORK CHECK FAILED:", e);
  process.exit(1);
});
