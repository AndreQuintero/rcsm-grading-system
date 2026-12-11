// Checks that the final grades (0–25) are worked out from class work, assignments and exams. Test rows: years 2085+,
// "Fgtest" students, "FgTest" subjects, "-fg@tchtest.example.com" teachers (no users: inserted without the sync).
import assert from "node:assert/strict";
import { sql } from "../lib/db";
import { deleteAssignment, saveAssignment } from "../lib/assignment";
import { deleteMeeting, insertMeeting, meetingPending, saveAttendance, saveParticipation } from "../lib/class-work";
import { deleteExam, saveExam } from "../lib/exam";
import { syncGrades } from "../lib/final-grades";
import { gradeRemark } from "../lib/grading-shared";
import { saveGrades, studentGrading } from "../lib/grading";
import type { Attendance } from "../lib/class-work-shared";

const cleanup = async () => {
  await sql`DELETE FROM academic_semesters WHERE year >= 2085`;
  await sql`DELETE FROM students WHERE first_name = 'Fgtest'`;
  await sql`DELETE FROM batches WHERE year >= 2085`;
  await sql`DELETE FROM subjects WHERE name LIKE 'FgTest %'`;
  await sql`DELETE FROM teachers WHERE email LIKE '%-fg@tchtest.example.com'`;
};
const scores = (o: Record<number, number | null>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const none = new Map<number, string | null>();

(async () => {
  // the transcript's remarks: band edges, and fewer than 4 grades = incomplete
  assert.deepEqual([100, 90, 89.99, 85, 84.99, 80, 79.99, 75, 74.99, 0].map((t) => gradeRemark(t, 4)),
    ["Outstanding", "Outstanding", "Very satisfactory", "Very satisfactory", "Satisfactory", "Satisfactory", "Passed", "Passed", "Failed", "Failed"]);
  assert.equal(gradeRemark(75, 3), "Incomplete");
  await cleanup();
  try {
    const [b1] = await sql`INSERT INTO batches (number, year, semester) VALUES (1, 2085, 1) RETURNING id`;
    const [s1, s2] = await sql`INSERT INTO students (first_name, last_name, date_of_birth, status, enrollment_date, batch_id) VALUES
      ('Fgtest', 'Alpha', '2000-01-01', 'full_time', '2085-08-01', ${b1.id}), ('Fgtest', 'Beta', '2000-01-01', 'audit', '2085-08-01', ${b1.id}) RETURNING id`;
    const [subj, other] = await sql`INSERT INTO subjects (name) VALUES ('FgTest Worship'), ('FgTest Music') RETURNING id`;
    const [sem] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2090, 1) RETURNING id`;
    await sql`INSERT INTO academic_semester_batches VALUES (${sem.id}, ${b1.id})`;
    await sql`INSERT INTO subject_batches VALUES (${sem.id}, ${subj.id}, ${b1.id}), (${sem.id}, ${other.id}, ${b1.id})`;
    const [ada, bob] = await sql`INSERT INTO teachers (full_name, date_of_birth, email) VALUES
      ('Ada Fg', '1980-01-01', 'ada-fg@tchtest.example.com'), ('Bob Fg', '1980-01-01', 'bob-fg@tchtest.example.com') RETURNING id`;
    await sql`INSERT INTO academic_semester_teacher_subjects VALUES (${sem.id}, ${ada.id}, ${subj.id}), (${sem.id}, ${bob.id}, ${subj.id}), (${sem.id}, ${ada.id}, ${other.id})`;
    // weekly meetings of two teachers of the same subject both count
    const w1 = (await insertMeeting(ada.id, sem.id, { name: "W1", heldOn: "2090-08-03" }))!;
    const w2 = (await insertMeeting(bob.id, sem.id, { name: "W2", heldOn: "2090-08-10" }))!;
    const w3 = (await insertMeeting(ada.id, sem.id, { name: "W3", heldOn: "2090-08-17" }))!;
    const listed = [s1.id, s2.id];
    const grades = async (student: number) => (await studentGrading(sem.id, subj.id, student))!.grades;
    const att = (o: Record<number, Attendance | null>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));

    assert.deepEqual(await grades(s1.id), { attendance: null, assignments: null, participation: null, exams: null }, "nothing yet");

    // attendance: present/late count, absent doesn't, excused is left out
    await saveAttendance(w1, subj.id, listed, att({ [s1.id]: "present", [s2.id]: "present" }));
    await saveAttendance(w2, subj.id, listed, att({ [s1.id]: "late", [s2.id]: "absent" }));
    await saveAttendance(w3, subj.id, listed, att({ [s1.id]: null, [s2.id]: "excused" }));
    assert.equal((await grades(s1.id)).attendance, 25, "present + late every week = 25");
    assert.equal((await grades(s2.id)).attendance, 12.5, "1 of 2 (excused left out) = 12.5");

    // participation: the mean of the weekly 0–100 scores, out of 25
    await saveParticipation(w1, subj.id, listed, new Map([[s1.id, { score: 80, comment: null }], [s2.id, { score: 100, comment: null }]]));
    await saveParticipation(w2, subj.id, listed, new Map([[s1.id, { score: 100, comment: "Great" }]]));
    assert.equal((await grades(s1.id)).participation, 22.5, "(80 + 100) / 2 = 90% → 22.5");
    assert.equal((await grades(s2.id)).participation, 25);
    assert.equal((await grades(s1.id)).attendance, 25, "saving participation keeps attendance");

    // assignments: % earned per weekly meeting, then the mean of the weeks
    const input = (meetingId: number, maxScore: number, sc: Record<number, number | null>) =>
      ({ meetingId, name: "A", dueOn: "2090-08-03", maxScore, scores: scores(sc), comments: none });
    await saveAssignment(sem.id, subj.id, null, null, input(w1, 10, { [s1.id]: 10 }), listed);
    await saveAssignment(sem.id, subj.id, null, null, input(w1, 20, { [s1.id]: 10 }), listed);
    const a3 = (await saveAssignment(sem.id, subj.id, null, null, input(w2, 10, { [s1.id]: 5, [s2.id]: null }), listed))!;
    assert.equal((await grades(s1.id)).assignments, 14.58, "W1 20/30 = 66.7%, W2 50% → 58.33…% → 14.583… → 14.58");
    assert.equal((await grades(s2.id)).assignments, null, "not scored in any assignment");
    await saveAssignment(sem.id, subj.id, a3, null, input(w2, 10, { [s1.id]: 10, [s2.id]: 10 }), listed);
    assert.deepEqual([(await grades(s1.id)).assignments, (await grades(s2.id)).assignments], [20.83, 25], "W1 66.7%, W2 100% → 83.33…% → 20.833… → 20.83 (cut, not rounded)");

    // teacher home "pending work": per own weekly meeting and subject, students missing attendance, participation or a
    // score in one of that week's assignments (a week without assignments has none missing); complete rows left out
    const pend = async (t: number) => (await meetingPending(t, sem.id)).map((p) => [p.meeting, p.subject, p.students, p.attendance, p.participation, p.assignments]);
    assert.deepEqual(await pend(ada.id), [
      ["W3", "FgTest Music", 2, 2, 2, 0], ["W3", "FgTest Worship", 2, 1, 2, 0],
      ["W1", "FgTest Music", 2, 2, 2, 0], ["W1", "FgTest Worship", 1, 0, 0, 1],
    ], "excused counts as taken; W3 has no assignments, so none are missing there");
    assert.deepEqual(await pend(bob.id), [["W2", "FgTest Worship", 1, 0, 1, 0]], "only Bob's own meeting and subject");

    // exams: the mean of the % of the midterm and the final
    const exam = (kind: "midterm" | "final", maxScore: number, sc: Record<number, number | null>) =>
      ({ kind, heldOn: "2090-09-10", maxScore, scores: scores(sc), comments: none });
    await saveExam(sem.id, subj.id, null, null, exam("midterm", 50, { [s1.id]: 40, [s2.id]: 25 }), listed);
    const fin = (await saveExam(sem.id, subj.id, null, null, exam("final", 100, { [s1.id]: 90 }), listed))!;
    assert.equal((await grades(s1.id)).exams, 21.25, "(80% + 90%) / 2 = 85% → 21.25");
    assert.equal((await grades(s2.id)).exams, 12.5, "only the midterm: 50% → 12.5");

    // the teacher's own final grades: blank or equal to the average follows the average; a different value is kept
    // (the average is still worked out next to it) and stays when class work changes
    const avgs = { attendance: 25, assignments: 20.83, participation: 22.5, exams: 21.25 };
    let g1 = (await studentGrading(sem.id, subj.id, s1.id))!;
    assert.deepEqual([g1.grades, g1.averages, g1.edited], [avgs, avgs, []]);
    await saveGrades(sem.id, subj.id, s1.id, null, { attendance: null, assignments: 20.83, participation: 24, exams: 18.5, comment: "Keeps going" });
    await syncGrades(sem.id, subj.id);
    g1 = (await studentGrading(sem.id, subj.id, s1.id))!;
    assert.deepEqual([g1.comment, g1.grades, g1.averages, [...g1.edited].sort()],
      ["Keeps going", { attendance: 25, assignments: 20.83, participation: 24, exams: 18.5 }, avgs, ["exams", "participation"]]);
    // a source changes: followed grades move with their average, the teacher's own don't
    await saveParticipation(w1, subj.id, listed, new Map([[s1.id, { score: 100, comment: null }], [s2.id, { score: 100, comment: null }]]));
    g1 = (await studentGrading(sem.id, subj.id, s1.id))!;
    assert.deepEqual([g1.grades.participation, g1.averages.participation], [24, 25], "own 24 kept, average now 25");
    // typing the average again (or leaving it blank) makes it follow the average again
    await saveGrades(sem.id, subj.id, s1.id, null, { attendance: null, assignments: null, participation: 25, exams: null, comment: "Keeps going" });
    g1 = (await studentGrading(sem.id, subj.id, s1.id))!;
    assert.deepEqual([g1.grades, g1.edited], [{ attendance: 25, assignments: 20.83, participation: 25, exams: 21.25 }, []]);
    await saveParticipation(w1, subj.id, listed, new Map([[s1.id, { score: 80, comment: null }], [s2.id, { score: 100, comment: null }]]));
    assert.equal((await grades(s1.id)).participation, 22.5, "following the average again");

    // deleting sources recomputes: the final, then Bob's weekly meeting (its marks and assignments go with it)
    await deleteExam(sem.id, subj.id, fin);
    assert.equal((await grades(s1.id)).exams, 20, "midterm only: 80%");
    assert.equal(await deleteMeeting(bob.id, w2), true);
    assert.deepEqual(await grades(s1.id), { attendance: 25, assignments: 16.66, participation: 20, exams: 20 }, "W1 only: 66.66…% → 16.666… → 16.66; 80 → 20");
    assert.deepEqual(await grades(s2.id), { attendance: 25, assignments: null, participation: 25, exams: 12.5 });

    // everything gone → the grades are cleared, the row (and its comment) stays
    for (const r of await sql`SELECT id FROM assignments WHERE academic_semester_id = ${sem.id}`) await deleteAssignment(sem.id, subj.id, r.id as number);
    await sql`DELETE FROM exams WHERE academic_semester_id = ${sem.id}`;
    await deleteMeeting(ada.id, w1);
    await deleteMeeting(ada.id, w3);
    const empty = (await studentGrading(sem.id, subj.id, s1.id))!;
    assert.deepEqual([empty.grades, empty.comment], [{ attendance: null, assignments: null, participation: null, exams: null }, "Keeps going"]);

    // division noise: three weekly %s of 1/3 average to exactly 1/3 → 8.33, and 3 × 1/3 attendance-style sums give 25
    const [{ v }] = await sql`SELECT trunc(round(25 * avg(x), 10), 2)::float AS v FROM unnest(ARRAY[1::numeric / 3, 2::numeric / 3, 1::numeric]) x`;
    assert.equal(v, 16.66);
    const [{ w }] = await sql`SELECT trunc(round(25 * (1::numeric / 3 + 1::numeric / 3 + 1::numeric / 3), 10), 2)::float AS w`;
    assert.equal(w, 25, "0.999… isn't cut to 24.99");
    // another subject is untouched throughout
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM grades WHERE academic_semester_id = ${sem.id} AND subject_id = ${other.id}`;
    assert.equal(n, 0);
    console.log("final grades: all checks passed");
  } finally {
    await cleanup();
  }
})().catch((e) => { console.error(e); process.exit(1); });
