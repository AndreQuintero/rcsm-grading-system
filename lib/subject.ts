import { sql } from "@/lib/db";
import { CREDIT_ERROR, parseCredit } from "@/lib/subject-shared";

export { CREDIT_MAX, parseCredit } from "@/lib/subject-shared";

export const SUBJECT_PAGE_SIZE = 10;

// Name filter is a case-insensitive substring match.
export async function listSubjectPage({ name = "", page = 1 }: { name?: string; page?: number }) {
  const rows = await sql`
    SELECT id, name, credit_hours, count(*) OVER() AS total
    FROM subjects
    WHERE (${name} = '' OR name ILIKE ${"%" + name + "%"})
    ORDER BY name, id
    LIMIT ${SUBJECT_PAGE_SIZE} OFFSET ${(page - 1) * SUBJECT_PAGE_SIZE}`;
  return { subjects: rows, total: rows.length ? Number(rows[0].total) : 0 };
}

// Every subject, for pickers and filters.
export async function allSubjects(): Promise<{ id: number; name: string }[]> {
  const rows = await sql`SELECT id, name FROM subjects ORDER BY name`;
  return rows.map((r) => ({ id: r.id as number, name: r.name as string }));
}

export async function getSubject(id: number) {
  const [s] = await sql`SELECT id, name, credit_hours FROM subjects WHERE id = ${id}`;
  return s ?? null;
}

export type SubjectFormState = { errors?: string; message?: string };

// Adds the names that are new (each with its optional credit) and reports the ones that already existed.
// A name typed twice keeps its first row.
export async function insertSubjects(rows: { name: string; credit: string }[]): Promise<SubjectFormState> {
  const byName = new Map<string, string>();
  for (const r of rows) {
    const n = String(r.name ?? "").trim();
    if (n && !byName.has(n)) byName.set(n, String(r.credit ?? ""));
  }
  const cleaned = [...byName.keys()];
  if (cleaned.length === 0) return { errors: "Add at least one subject name." };
  if (cleaned.some((n) => n.length > 100)) return { errors: "Subject names must be 100 characters or fewer." };
  const credits = cleaned.map((n) => parseCredit(byName.get(n)));
  if (credits.some((c) => c.error)) return { errors: CREDIT_ERROR };

  const inserted = await sql`INSERT INTO subjects (name, credit_hours)
    SELECT * FROM unnest(${cleaned}::text[], ${credits.map((c) => c.credit ?? null)}::int[]) ON CONFLICT (name) DO NOTHING RETURNING name`;
  const added = inserted.map((r) => r.name as string);
  const skipped = cleaned.filter((n) => !added.includes(n));

  const message = `Added ${added.length} subject${added.length === 1 ? "" : "s"}.`;
  return skipped.length ? { message: `${message} Already existed: ${skipped.join(", ")}.` } : { message };
}

// Renames a subject and sets its credit (blank clears it).
export async function updateSubjectRow(id: number, rawName: string, rawCredit: string): Promise<SubjectFormState> {
  const name = String(rawName ?? "").trim();
  if (!name) return { errors: "Enter a subject name." };
  if (name.length > 100) return { errors: "Subject names must be 100 characters or fewer." };
  const c = parseCredit(rawCredit);
  if (c.error) return { errors: c.error };
  try {
    const rows = await sql`UPDATE subjects SET name = ${name}, credit_hours = ${c.credit} WHERE id = ${id} RETURNING id`;
    if (!rows.length) return { errors: "This subject no longer exists." };
  } catch (e) {
    // 23505 = unique_violation (duplicate name)
    if ((e as { code?: string }).code === "23505") return { errors: "A subject with this name already exists." };
    throw e;
  }
  return { message: `Updated ${name}.` };
}
