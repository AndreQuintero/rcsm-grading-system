"use client";

import { useActionState, useState } from "react";
import { Avatar } from "@/app/_dashboard/Avatar";
import { FormCard } from "@/components/form-card";
import { FieldError } from "@/components/form-message";
import { useSavedRedirect } from "@/components/use-saved-redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GRADE_MAX, GRADE_TYPES, asGrade, gradeError, splitTotal, twoDecimals, type GradeKey, type Grades } from "@/lib/grading-shared";
import { cn } from "@/lib/utils";
import { saveFinalGradesAction } from "../../../actions";

type Student = { id: number; name: string; hasPhoto: boolean; batch: string; grades: Grades; averages: Grades };
type Row = Record<GradeKey | "total", string>;

const str = (v: number | null) => (v === null ? "" : String(v));
// the total of the grades typed so far (2 decimals cut off, like everywhere), "" when none is valid
const totalOf = (r: Row) => {
  const given = GRADE_TYPES.map((t) => asGrade(r[t.key])).filter((v): v is number => v !== null);
  return given.length ? String(twoDecimals(given.reduce((a, b) => a + b, 0))) : "";
};

// The whole subject in one form, for copying a paper sheet: per student the 4 grades (0–25) and the total (0–100).
// Typing a grade updates the total; typing a total splits it equally over the 4 grades. Controlled, so typed values
// survive React's form reset after an error.
export function FinalGradesForm({ semesterId, subjectId, students, back }: { semesterId: number; subjectId: number; students: Student[]; back: string }) {
  const saved = useSavedRedirect(back);
  const [rows, setRows] = useState<Record<number, Row>>(() =>
    Object.fromEntries(students.map((s) => {
      const r = Object.fromEntries(GRADE_TYPES.map((t) => [t.key, str(s.grades[t.key])])) as Row;
      return [s.id, { ...r, total: totalOf(r) }];
    })),
  );
  const [state, action, pending] = useActionState(async (prev: { errors?: Record<string, string>; message?: string }, fd: FormData) => {
    const r = await saveFinalGradesAction(semesterId, subjectId, prev, fd);
    if (!r.errors) saved(r.message);
    return r;
  }, {});
  const e = state.errors ?? {};
  // checked as they are typed, so a wrong grade is fixed right away (the server checks again)
  const badTotal = students.some((s) => rows[s.id].total.trim() !== "" && !splitTotal(rows[s.id].total));
  const badGrade = students.some((s) => GRADE_TYPES.some((t) => gradeError(rows[s.id][t.key])));

  const setGrade = (id: number, key: GradeKey, v: string) =>
    setRows((x) => { const r = { ...x[id], [key]: v }; return { ...x, [id]: { ...r, total: totalOf(r) } }; });
  const setTotal = (id: number, v: string) =>
    setRows((x) => {
      const split = splitTotal(v);
      const r = split ? (Object.fromEntries(GRADE_TYPES.map((t, i) => [t.key, String(split[i])])) as Row) : x[id];
      return { ...x, [id]: { ...r, total: v } };
    });

  return (
    <form action={action}>
      <FormCard footer={<Button type="submit" size="lg" disabled={pending || badTotal || badGrade}>{pending ? "Saving…" : "Save grades"}</Button>}>
        {(badGrade || badTotal || Object.keys(e).length > 0) && <FieldError message="Some grades need fixing below." />}
        <p className="text-sm text-muted-foreground">
          Each grade is 0–{GRADE_MAX} with up to 2 decimals. Type the 4 grades, or only the total out of 100 to split it equally.
          A grade left empty follows the semester average worked out from the class work (shown as a hint).
        </p>
        <ul className="flex flex-col divide-y divide-border/70 rounded-2xl border border-border/70">
          {students.map((s) => {
            const r = rows[s.id];
            const bad = GRADE_TYPES.some((t) => gradeError(r[t.key])) || (r.total.trim() !== "" && !splitTotal(r.total));
            return (
              <li key={s.id} className={cn("flex flex-col gap-3 px-4 py-4", bad && "bg-destructive/5")}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
                <div className="flex min-w-0 items-center gap-3 lg:w-64 lg:shrink-0">
                  <Avatar src={s.hasPhoto ? `/students/${s.id}/photo` : null} className="size-11" />
                  <span className="min-w-0">
                    <span id={`st-${s.id}`} className="block truncate font-medium">{s.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">{s.batch}</span>
                  </span>
                </div>
                <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-5">
                  {GRADE_TYPES.map((t) => {
                    const name = `${t.key}-${s.id}`;
                    const avg = s.averages[t.key];
                    return (
                      <label key={t.key} className="flex flex-col gap-1">
                        <span className="text-xs text-muted-foreground">{t.short}<span className="sr-only"> for {s.name}</span></span>
                        <Input
                          name={name}
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder={avg === null ? "–" : `avg ${avg}`}
                          value={r[t.key]}
                          onChange={(ev) => setGrade(s.id, t.key, ev.target.value)}
                          aria-invalid={Boolean(gradeError(r[t.key])) || undefined}
                          className="h-10 text-right font-medium tabular-nums"
                        />
                      </label>
                    );
                  })}
                  <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
                    <span className="text-xs font-medium text-foreground">Total / 100<span className="sr-only"> for {s.name}</span></span>
                    <Input
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="–"
                      value={r.total}
                      onChange={(ev) => setTotal(s.id, ev.target.value)}
                      aria-invalid={(r.total.trim() !== "" && !splitTotal(r.total)) || undefined}
                      className="h-10 border-primary/40 bg-primary/5 text-right font-heading text-base font-bold tabular-nums"
                    />
                  </label>
                </div>
                </div>
                {GRADE_TYPES.map((t) => {
                  const err = gradeError(r[t.key]);
                  return <FieldError key={t.key} message={err ? `${t.short}: ${err}` : undefined} />;
                })}
                {r.total.trim() !== "" && !splitTotal(r.total) && <FieldError message="The total is a number from 0 to 100 with up to 2 decimals." />}
              </li>
            );
          })}
        </ul>
      </FormCard>
    </form>
  );
}
