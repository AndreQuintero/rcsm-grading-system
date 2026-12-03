import assert from "node:assert/strict";
import { sql } from "../lib/db";
import { getSubject, insertSubjects, listSubjectPage, parseCredit, updateSubjectRow } from "../lib/subject";

const createSubjects = (names: string[], credits: Record<string, string> = {}) =>
  insertSubjects(names.map((name) => ({ name, credit: credits[name.trim()] ?? "" })));

(async () => {
  await sql`DELETE FROM subjects WHERE name LIKE 'TestSubj %'`;

  // trims, drops blanks, removes duplicates in the input
  const first = await createSubjects(["  TestSubj Math ", "", "TestSubj Art", "TestSubj Math"]);
  assert.equal(first.message, "Added 2 subjects.");
  const rows = await sql`SELECT name FROM subjects WHERE name LIKE 'TestSubj %' ORDER BY name`;
  assert.deepEqual(rows.map((r) => r.name), ["TestSubj Art", "TestSubj Math"]);

  // existing names are reported, not duplicated
  const again = await createSubjects(["TestSubj Art", "TestSubj Music"]);
  assert.equal(again.message, "Added 1 subject. Already existed: TestSubj Art.");

  // validation
  assert.match((await createSubjects(["", "   "])).errors ?? "", /at least one/);
  assert.match((await createSubjects(["x".repeat(101)])).errors ?? "", /100 characters/);

  // credit: optional whole hours 1–1000
  assert.deepEqual(["", " 40 ", "1", "1000"].map((x) => parseCredit(x).credit), [null, 40, 1, 1000]);
  for (const bad of ["0", "1001", "2.5", "-3", "abc", "1e2"]) assert.ok(parseCredit(bad).error, bad);
  assert.match((await createSubjects(["TestSubj Bad"], { "TestSubj Bad": "0" })).errors ?? "", /whole hours/);
  assert.equal((await sql`SELECT 1 FROM subjects WHERE name = 'TestSubj Bad'`).length, 0, "nothing saved on a bad credit");
  await createSubjects(["TestSubj Hours", "TestSubj Hours", "TestSubj NoHours"], { "TestSubj Hours": "40" });
  const hours = Object.fromEntries((await sql`SELECT name, credit_hours FROM subjects WHERE name LIKE 'TestSubj %Hours'`).map((r) => [r.name, r.credit_hours]));
  assert.deepEqual(hours, { "TestSubj Hours": 40, "TestSubj NoHours": null });
  const [h] = await sql`SELECT id FROM subjects WHERE name = 'TestSubj Hours'`;
  assert.equal((await listSubjectPage({ name: "TestSubj Hours" })).subjects[0].credit_hours, 40);
  assert.equal((await updateSubjectRow(h.id, "TestSubj Hours", "12")).message, "Updated TestSubj Hours.");
  assert.equal((await getSubject(h.id))?.credit_hours, 12);
  assert.ok((await updateSubjectRow(h.id, "TestSubj Hours", "1001")).errors);
  assert.equal((await getSubject(h.id))?.credit_hours, 12, "a bad credit changes nothing");
  await updateSubjectRow(h.id, "TestSubj Hours", " ");
  assert.equal((await getSubject(h.id))?.credit_hours, null, "blank clears it");
  assert.match((await updateSubjectRow(h.id, "TestSubj Art", "")).errors ?? "", /already exists/);

  // listing: 12 rows, paging and name filter
  await sql`DELETE FROM subjects WHERE name LIKE 'PageSubj %'`;
  for (let i = 0; i < 12; i++) await sql`INSERT INTO subjects (name) VALUES (${`PageSubj ${String(i).padStart(2, "0")}`})`;
  const p1 = await listSubjectPage({ name: "pagesubj", page: 1 });
  assert.equal(p1.total, 12);
  assert.equal(p1.subjects.length, 10);
  const p2 = await listSubjectPage({ name: "pagesubj", page: 2 });
  assert.equal(p2.subjects.length, 2);
  const one = await getSubject(p2.subjects[0].id as number);
  assert.equal(one?.name, p2.subjects[0].name);
  assert.equal(await getSubject(2147483000), null);
  await sql`DELETE FROM subjects WHERE name LIKE 'PageSubj %'`;

  await sql`DELETE FROM subjects WHERE name LIKE 'TestSubj %'`;
  console.log("all subject checks passed");
})().catch((e) => {
  console.error("SUBJECT CHECK FAILED:", e);
  process.exit(1);
});
