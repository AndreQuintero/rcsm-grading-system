import Image from "next/image";
import { Avatar } from "@/app/_dashboard/Avatar";
import { periodKey } from "@/lib/dashboard";
import { formatDate } from "@/lib/dates";
import { GRADE_SCALE, GRADE_TYPES, gradeRemark, gradeTotal } from "@/lib/grading-shared";
import type { StudentRecordView } from "@/lib/student-records";
import { semesterStart } from "@/lib/student-status-shared";

// Who signs the printed transcript (by hand, above the line).
const SIGNERS = [
  { name: "Rose Depillo", title: "School administrator", role: "Prepared by" },
  { name: "Nathan Rullen", title: "School director", role: "Approved by" },
];

const band = "bg-primary px-3 py-0.5 text-center text-xs font-bold tracking-[0.25em] text-primary-foreground uppercase";
const cell = "border border-foreground/70 px-2 py-0.5";
const head = `${cell} bg-primary/10 text-center text-[10px] font-bold uppercase`;

const hours = (h: number | null) => (h === null ? "–" : `${h} hour${h === 1 ? "" : "s"}`);
const mdy = (d: string) => `${d.slice(5, 7)}-${d.slice(8, 10)}-${d.slice(0, 4)}`;

// The record as an official transcript of record: what "Export PDF" prints in place of the screen layout (hidden on
// screen). One table per semester exported, oldest first, then the grading criteria and the two signatures.
export function Transcript({ view: v, photo }: { view: StudentRecordView; photo: string | null }) {
  const s = v.student;
  const semesters = [...new Map(v.rows.map((r) => [r.period.id, r.period])).values()].sort((a, b) => periodKey(a) - periodKey(b));
  const years = semesters.map((p) => p.year);
  const sy = years.length ? (Math.min(...years) === Math.max(...years) ? `${years[0]}` : `${Math.min(...years)} – ${Math.max(...years)}`) : null;
  const info = [
    [
      { label: "Last name", value: s.lastName },
      { label: "First name", value: s.firstName },
      { label: "M.I.", value: s.middleName ? `${s.middleName[0]}.` : "–" },
      { label: "I.D. number", value: String(s.id).padStart(10, "0") },
    ],
    [
      { label: "Birthdate", value: mdy(s.dateOfBirth) },
      { label: "Batch", value: s.batch ?? "No batch" },
      { label: "Email", value: s.email ?? "–" },
    ],
  ];

  return (
    <article aria-label="Official transcript of record" className="hidden text-[10.5px] leading-tight text-foreground print:block">
      <header className="flex items-center gap-4">
        <Image src="/logo.png" alt="" width={64} height={64} className="size-16 rounded-full" />
        <div>
          <p className="text-base font-extrabold tracking-wide text-primary uppercase">Revival Cry School of Ministry Philippines</p>
          <h1 className="font-heading text-2xl leading-tight font-bold uppercase">Official transcript of record</h1>
          {sy && <p className="text-sm italic">S.Y {sy}</p>}
        </div>
      </header>

      <section aria-label="Student's information" className="mt-2.5 flex gap-3 break-inside-avoid">
        <div className="w-24 shrink-0 border border-foreground/70 p-1">
          <Avatar src={photo} className="aspect-[4/5] h-auto w-full rounded-none ring-0" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className={band}>Student&apos;s information</h2>
          {info.map((row, i) => (
            <dl key={i} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
              {row.map((f) => (
                <div key={f.label} className="flex flex-col-reverse">
                  <dt className={`${head} border-t-0`}>{f.label}</dt>
                  <dd className={`${cell} truncate text-center`}>{f.value}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
      </section>

      {semesters.map((p) => {
        const start = semesterStart(p);
        return (
          <section key={p.id} aria-label={`${p.semester === 1 ? "First" : "Second"} semester ${p.year}`} className="mt-2.5 break-inside-avoid">
            <h2 className={band}>
              {p.semester === 1 ? "First" : "Second"} semester ({formatDate(start).replace(/ \d+\w+,/, "")})
            </h2>
            <table className="mt-1 w-full border-collapse">
              <thead>
                <tr>
                  <th className={`${head} w-[52%]`}>Subject</th>
                  <th className={head}>Units</th>
                  <th className={head}>Total grade</th>
                  <th className={head}>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {v.rows.filter((r) => r.period.id === p.id).map((r) => {
                  const t = gradeTotal(r.grades);
                  const complete = t.given === GRADE_TYPES.length;
                  return (
                    <tr key={r.subjectId}>
                      <td className={`${cell} text-center uppercase`}>{r.subject}</td>
                      <td className={`${cell} text-center uppercase`}>{hours(r.credit)}</td>
                      <td className={`${cell} text-center font-semibold tabular-nums`}>{complete ? t.total : "INC"}</td>
                      <td className={`${cell} text-center uppercase`}>{gradeRemark(t.total, t.given)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}

      <section aria-label="Grading system" className="mt-2.5 grid grid-cols-[11rem_1fr] gap-x-2 gap-y-1 break-inside-avoid">
        <h2 className="flex items-center justify-center bg-sidebar px-2 text-center text-xs font-bold text-white uppercase">Grading system</h2>
        <div className="border border-foreground/70">
          <p className="bg-primary py-0.5 text-center text-[10px] font-bold text-primary-foreground uppercase">Grading scale</p>
          <ul className="grid grid-cols-3 gap-x-3 px-3 py-1 text-[10px] uppercase">
            {GRADE_SCALE.map((g) => <li key={g.remark}>• {g.range} — {g.remark}</li>)}
            <li>• INC — Incomplete</li>
          </ul>
        </div>
        <h2 className="flex items-center justify-center bg-sidebar px-2 py-1 text-center text-xs font-bold text-white uppercase">Grading components</h2>
        <ul className="flex flex-wrap gap-x-4 border border-foreground/70 px-3 py-1 text-[10px] uppercase">
          <li>• Attendance – 25%</li>
          <li>• Assignments and activities – 25%</li>
          <li>• Class participation – 25%</li>
          <li>• Midterm and final examinations – 25%</li>
          <li>• Total: 100%</li>
        </ul>
        <h2 className="flex items-center justify-center bg-sidebar px-2 py-1 text-center text-xs font-bold text-white uppercase">Academic remarks</h2>
        <p className="border border-foreground/70 px-3 py-1 text-[10px] uppercase">
          The final rating represents the student&apos;s overall academic performance based on the prescribed course
          requirements and weighted grading components.
        </p>
      </section>

      <section aria-label="Signatures" className="mt-10 grid grid-cols-2 gap-16 px-8 break-inside-avoid">
        {SIGNERS.map((x) => (
          <div key={x.name} className="text-center">
            <p className="border-b border-foreground pb-1 font-heading text-lg">{x.name}</p>
            <p className="mt-1 text-xs font-bold uppercase">{x.title}</p>
            <p className="text-[9px] font-semibold tracking-wide text-muted-foreground uppercase">{x.role}</p>
          </div>
        ))}
      </section>
    </article>
  );
}
