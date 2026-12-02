// Checks of midterm & final exams against the real database. Test rows: years 2085+, "Exmtest" students, "ExmTest"
// subjects; all removed at the end (exams cascade with their semester).
import assert from "node:assert/strict";
import { sql } from "../lib/db";
import { assignmentStudents } from "../lib/assignment";
import { deleteExam, examCounts, examScoresAbove, examTaken, getExam, listExams, saveExam } from "../lib/exam";
import { examName, examTakenMessage, parseExam } from "../lib/exam-shared";

const cleanup = async () => {
  await sql`DELETE FROM academic_semesters WHERE year >= 2085`;
  await sql`DELETE FROM students WHERE first_name = 'Exmtest'`;
  await sql`DELETE FROM batches WHERE year >= 2085`;
  await sql`DELETE FROM subjects WHERE name LIKE 'ExmTest %'`;
};
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const input = (o: Record<string, string>) => {
  const r = parseExam(fd(o));
  assert.ok(r.data, JSON.stringify(r.errors));
  return r.data;
};

(async () => {
  await cleanup();
  try {
    // parsing: kind, date and maximum required; scores blank or 0..max; comments ≤ 2000
    const ok = parseExam(fd({ kind: "midterm", heldOn: "2090-09-10", maxScore: "100", "score-7": "88", "score-8": "", "comment-8": " late ", "comment-7": "" }));
    assert.deepEqual([ok.data?.kind, ok.data?.heldOn, ok.data?.maxScore, [...ok.data!.scores], [...ok.data!.comments]],
      ["midterm", "2090-09-10", 100, [[7, 88], [8, null]], [[8, "late"], [7, null]]]);
    assert.deepEqual(Object.keys(parseExam(fd({ kind: "quiz", heldOn: "2090-02-30", maxScore: "1001" })).errors!).sort(), ["heldOn", "kind", "maxScore"]);
    assert.ok(parseExam(fd({ heldOn: "2090-01-01", maxScore: "10" })).errors?.kind, "kind required");
    assert.ok(parseExam(fd({ kind: "final", heldOn: "2090-01-01", maxScore: "10", "score-1": "11" })).errors?.["score-1"], "above max");
    assert.ok(parseExam(fd({ kind: "final", heldOn: "2090-01-01", maxScore: "10", "comment-1": "x".repeat(2001) })).errors?.["comment-1"]);
    assert.equal(examName("Worship", "midterm", { year: 2090, semester: 1 }), "Worship Midterm exam - 2090 - 1st Semester");
    assert.equal(examName("Worship", "final", { year: 2090, semester: 2 }), "Worship Final exam - 2090 - 2nd Semester");
    assert.equal(examTakenMessage("Worship", "final", { year: 2090, semester: 2 }), "A final exam is already registered for Worship in 2090 – 2nd semester. Edit it instead.");

    // setup: a semester with a bound batch (2 active students + 1 inactive)
    const [b1] = await sql`INSERT INTO batches (number, year, semester) VALUES (1, 2085, 1) RETURNING id`;
    const [s1, s2] = await sql`INSERT INTO students (first_name, last_name, date_of_birth, status, enrollment_date, batch_id) VALUES
      ('Exmtest', 'Alpha', '2000-01-01', 'full_time', '2085-08-01', ${b1.id}), ('Exmtest', 'Beta', '2000-01-01', 'audit', '2085-08-01', ${b1.id}),
      ('Exmtest', 'Gone', '2000-01-01', 'inactive', '2085-08-01', ${b1.id}) RETURNING id`;
    const [worship, music] = await sql`INSERT INTO subjects (name) VALUES ('ExmTest Worship'), ('ExmTest Music') RETURNING id`;
    const [sem] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2090, 1) RETURNING id`;
    await sql`INSERT INTO academic_semester_batches VALUES (${sem.id}, ${b1.id})`;
    await sql`INSERT INTO subject_batches VALUES (${sem.id}, ${worship.id}, ${b1.id})`;
    const listed = (await assignmentStudents(sem.id, worship.id)).students.map((s) => s.id);
    assert.equal(listed.length, 2, "inactive left out");

    // create a midterm with one score + comment; the other student blank
    assert.equal(await examTaken(sem.id, worship.id, "midterm"), null);
    const mid = await saveExam(sem.id, worship.id, null, null, input({
      kind: "midterm", heldOn: "2090-09-10", maxScore: "50", [`score-${s1.id}`]: "40", [`comment-${s1.id}`]: "Good", [`score-${s2.id}`]: "",
    }), listed);
    assert.ok(mid);
    // a second midterm: examTaken finds it, and the table refuses it (unique violation) even without that check
    assert.equal(await examTaken(sem.id, worship.id, "midterm"), mid);
    assert.equal(await examTaken(sem.id, worship.id, "midterm", mid), null, "an exam doesn't block itself");
    await assert.rejects(saveExam(sem.id, worship.id, null, null, input({ kind: "midterm", heldOn: "2090-09-11", maxScore: "10" }), listed), (e: { code?: string }) => e.code === "23505");

    // the final; then the midterm can't become a final
    const fin = await saveExam(sem.id, worship.id, null, null, input({ kind: "final", heldOn: "2090-11-20", maxScore: "100", [`score-${s2.id}`]: "70" }), listed);
    assert.equal(await examTaken(sem.id, worship.id, "final", mid), fin, "swapping the midterm to final is refused");
    await assert.rejects(saveExam(sem.id, worship.id, mid, null, input({ kind: "final", heldOn: "2090-09-10", maxScore: "50" }), listed), (e: { code?: string }) => e.code === "23505");

    // list: midterm first, scored counts and averages; counts per subject
    assert.deepEqual((await listExams(sem.id, worship.id)).map((e) => [e.kind, e.graded, e.avg, e.maxScore]), [["midterm", 1, 40, 50], ["final", 1, 70, 100]]);
    assert.deepEqual([...(await examCounts(sem.id))], [[worship.id, 2]]);
    assert.deepEqual(await listExams(sem.id, music.id), []);

    // edit: scores + comments; a comment alone isn't scored; blanks remove the row
    await saveExam(sem.id, worship.id, mid, null, input({
      kind: "midterm", heldOn: "2090-09-12", maxScore: "50", [`score-${s1.id}`]: "", [`comment-${s1.id}`]: "Retake", [`score-${s2.id}`]: "30",
    }), listed);
    let m = await getExam(sem.id, worship.id, mid!);
    assert.deepEqual([m?.heldOn, m?.scores, m?.comments], ["2090-09-12", { [s2.id]: 30 }, { [s1.id]: "Retake" }]);
    assert.deepEqual((await listExams(sem.id, worship.id))[0].avg, 30);
    await saveExam(sem.id, worship.id, mid, null, input({ kind: "midterm", heldOn: "2090-09-12", maxScore: "50", [`score-${s2.id}`]: "30" }), listed);
    m = await getExam(sem.id, worship.id, mid!);
    assert.deepEqual(m?.comments, {}, "blank comment and score → row removed");
    const [{ n: rows }] = await sql`SELECT count(*)::int AS n FROM exam_scores WHERE exam_id = ${mid}`;
    assert.equal(rows, 1);

    // scores of students no longer listed still bound the maximum
    assert.equal(await examScoresAbove(fin!, 60, [s1.id]), 1);
    assert.equal(await examScoresAbove(fin!, 60, listed), 0);

    // wrong semester/subject: not found, not updated, not deleted
    assert.equal(await getExam(sem.id, music.id, mid!), null);
    assert.equal(await saveExam(sem.id, music.id, mid, null, input({ kind: "midterm", heldOn: "2090-09-12", maxScore: "50" }), listed), null);
    await deleteExam(sem.id, music.id, mid!);
    assert.ok(await getExam(sem.id, worship.id, mid!));

    // delete cascades the scores; the kind is free again
    await deleteExam(sem.id, worship.id, mid!);
    assert.equal(await getExam(sem.id, worship.id, mid!), null);
    const [{ n: left }] = await sql`SELECT count(*)::int AS n FROM exam_scores WHERE exam_id = ${mid}`;
    assert.equal(left, 0);
    assert.equal(await examTaken(sem.id, worship.id, "midterm"), null);

    console.log("exams: all checks passed");
  } finally {
    await cleanup();
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM exams e JOIN academic_semesters a ON a.id = e.academic_semester_id WHERE a.year >= 2085`;
    assert.equal(n, 0, "test exams left behind");
  }
})().catch((e) => { console.error(e); process.exit(1); });
