// Checks of the admin rankings. Test rows: years 2085+, "Ranktest" students, "TchTest" subjects; all removed at the end.
import assert from "node:assert/strict";
import { sql } from "../lib/db";
import { rankings } from "../lib/rankings";

const cleanup = async () => {
  await sql`DELETE FROM academic_semesters WHERE year >= 2085`;
  await sql`DELETE FROM students WHERE first_name = 'Ranktest'`;
  await sql`DELETE FROM batches WHERE year >= 2085`;
  await sql`DELETE FROM subjects WHERE name LIKE 'TchTest %'`;
};

(async () => {
  await cleanup();
  try {
    const [b1] = await sql`INSERT INTO batches (number, year, semester) VALUES (8, 2085, 1) RETURNING id`;
    const [b2] = await sql`INSERT INTO batches (number, year, semester) VALUES (9, 2086, 1) RETURNING id`;
    const add = (last: string, status: string, batch: number | null) =>
      sql`INSERT INTO students (first_name, last_name, date_of_birth, status, enrollment_date, batch_id)
          VALUES ('Ranktest', ${last}, '2000-01-01', ${status}, '2085-08-01', ${batch}) RETURNING id`.then((r) => r[0].id as number);
    const ann = await add("Ann", "full_time", b1.id), bob = await add("Bob", "audit", b1.id), cy = await add("Cy", "full_time", b2.id);
    const gone = await add("Gone", "inactive", b1.id), lone = await add("Lone", "full_time", null);
    const [s1, s2] = await sql`INSERT INTO subjects (name) VALUES ('TchTest R1'), ('TchTest R2') RETURNING id`;
    const [a1] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2091, 1) RETURNING id`;
    const [a2] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2092, 1) RETURNING id`;
    const [a3] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2093, 1) RETURNING id`;
    const [a4] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2092, 2) RETURNING id`; // Jan–May 2092: before a2
    const [a5] = await sql`INSERT INTO academic_semesters (year, semester) VALUES (2094, 1) RETURNING id`; // no batches
    await sql`INSERT INTO academic_semester_batches VALUES (${a1.id}, ${b1.id}), (${a1.id}, ${b2.id}), (${a2.id}, ${b1.id}), (${a3.id}, ${b1.id})`;
    await sql`INSERT INTO grades (academic_semester_id, subject_id, student_id, attendance, assignments, participation, exams) VALUES
      (${a1.id}, ${s1.id}, ${ann}, 25, 25, 25, 25), (${a1.id}, ${s1.id}, ${bob}, 20, 20, 20, 20),
      (${a2.id}, ${s2.id}, ${ann}, 10, NULL, NULL, NULL), (${a2.id}, ${s2.id}, ${bob}, 22.55, 20, 20, 20),
      (${a1.id}, ${s1.id}, ${cy}, 25, 25, 25, 25), (${a1.id}, ${s1.id}, ${gone}, 25, 25, 25, 25),
      (${a1.id}, ${s2.id}, ${lone}, 5, 5, NULL, NULL), (${a2.id}, ${s1.id}, ${cy}, NULL, NULL, NULL, NULL),
      (${a3.id}, ${s1.id}, ${ann}, 0, 0, 0, 0), (${a4.id}, ${s1.id}, ${bob}, 25, 25, 25, 25)`;

    // by semester: that semester's grades only, grouped by batch (newest first, "No batch" last), dense places, inactive out
    const r1 = await rankings({ semesterId: a1.id });
    assert.deepEqual(r1.batches.map((b) => [b.label.match(/\d+th batch/)?.[0] ?? b.label, b.students.map((s) => [s.name, s.score, s.place])]), [
      ["9th batch", [["Ranktest Cy", 100, 1]]],
      ["8th batch", [["Ranktest Ann", 100, 1], ["Ranktest Bob", 80, 2]]],
      ["No batch", [["Ranktest Lone", 10, 1]]],
    ]);
    assert.equal(r1.students, 4);
    assert.deepEqual(r1.best.overall.map((s) => [s.name, s.place]), [["Ranktest Ann", 1], ["Ranktest Cy", 1], ["Ranktest Bob", 2], ["Ranktest Lone", 3]]);
    assert.deepEqual(r1.best.participation.map((s) => s.name), ["Ranktest Ann", "Ranktest Cy", "Ranktest Bob"], "no participation grade: not in that chart");
    const r2 = await rankings({ semesterId: a2.id });
    assert.deepEqual(r2.batches.map((b) => b.students.map((s) => [s.name, s.score, s.semesters])), [[["Ranktest Bob", 82.55, 1], ["Ranktest Ann", 10, 1]]], "not cumulative");

    // by batch: the chosen batches only, every grade of every semester
    const rb = await rankings({ batchIds: [b1.id] });
    assert.deepEqual(rb.batches.map((b) => b.students.map((s) => [s.name, s.score, s.semesters, s.place])), [
      [["Ranktest Bob", 87.51, 3, 1], ["Ranktest Ann", 36.66, 3, 2]],
    ]);
    assert.equal(rb.best.attendance[0].types.attendance, 22.51);
    const rbb = await rankings({ batchIds: [b1.id, b2.id] });
    assert.deepEqual(rbb.batches.map((b) => b.students.map((s) => s.name)), [["Ranktest Cy"], ["Ranktest Bob", "Ranktest Ann"]]);
    const [b3] = await sql`INSERT INTO batches (number, year, semester) VALUES (7, 2087, 1) RETURNING id`;
    assert.equal((await rankings({ batchIds: [b3.id] })).students, 0, "a batch with no grades");

    // all semesters: average of subject totals across semesters, per-type averages where given (2 decimals cut)
    const all = await rankings({ semesterId: null });
    const ours = all.batches.flatMap((b) => b.students).filter((s) => s.name.startsWith("Ranktest "));
    const by = Object.fromEntries(ours.map((s) => [s.name.split(" ")[1], s]));
    assert.deepEqual(Object.keys(by).sort(), ["Ann", "Bob", "Cy", "Lone"]);
    assert.deepEqual([by.Ann.score, by.Ann.subjects, by.Ann.semesters, by.Ann.types], [36.66, 3, 3, { attendance: 11.66, assignments: 12.5, participation: 12.5, exams: 12.5 }]);
    assert.deepEqual([by.Bob.score, by.Bob.types.attendance], [87.51, 22.51]);
    assert.equal(by.Cy.subjects, 1, "a row with no grade doesn't count");
    assert.deepEqual(await rankings({ semesterId: a5.id }), { batches: [], best: { overall: [], attendance: [], assignments: [], participation: [], exams: [] }, students: 0 });

    console.log("all rankings checks passed");
  } finally {
    await cleanup();
  }
})().catch((e) => {
  console.error("RANKINGS CHECK FAILED:", e);
  process.exit(1);
});
