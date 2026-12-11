"use client";

import { TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/form-message";
import { useSavedRedirect } from "@/components/use-saved-redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { asGrade, COMMENT_MAX, gradeError, GRADE_MAX, GRADE_TYPES, gradeTotal, type GradeFormState, type GradeKey, type Grades } from "@/lib/grading-shared";
import { cn } from "@/lib/utils";
import { saveGradesAction } from "../../../actions";

type Props = {
  semesterId: number; subjectId: number; studentId: number;
  grades: Grades; averages: Grades; comment: string; saved: string | null;
};

// Where each semester average comes from (lib/final-grades.ts works them out).
const SOURCE: Record<GradeKey, string> = {
  attendance: "weekly attendance (present or late out of the weeks taken)",
  assignments: "the % earned in each weekly meeting's assignments",
  participation: "the weekly participation scores",
  exams: "the % earned in the midterm and final exam",
};

// The 4 final grades start at the semester averages worked out from class work, assignments and exams; the teacher
// may set a different one (blank = use the average). A grade that differs from its average says so and shows the
// average. Controlled, so the live total and the inputs survive React's form reset after the action.
export function GradeForm({ semesterId, subjectId, studentId, grades, averages, comment, saved }: Props) {
  const [v, setV] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(GRADE_TYPES.map((t) => [t.key, grades[t.key] === null ? "" : String(grades[t.key])])),
    comment,
  }));
  // after a save, back to the subject's students
  const savedRedirect = useSavedRedirect(`/teacher/gradings/${semesterId}/${subjectId}`);
  const [state, action, pending] = useActionState(async (prev: GradeFormState, fd: FormData) => {
    const r = await saveGradesAction(semesterId, subjectId, studentId, prev, fd);
    if (r.message) savedRedirect(r.message);
    else if (r.errors?.form) toast.error(r.errors.form);
    return r;
  }, {});
  const e = state.errors ?? {};
  // what each grade will be: the typed value, or the average when left blank (an invalid value counts as not given)
  const final = Object.fromEntries(
    GRADE_TYPES.map((t) => [t.key, v[t.key].trim() === "" ? averages[t.key] : asGrade(v[t.key])]),
  ) as Grades;
  const { total, given } = gradeTotal(final);
  // a grade is checked as it is typed (the server checks again); a stale server error goes once the value is fixed
  const errOf = (k: GradeKey) => gradeError(v[k]) ?? undefined;
  const badGrade = GRADE_TYPES.some((t) => errOf(t.key));

  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4 rounded-2xl bg-sidebar px-6 py-5 text-white" aria-live="polite">
        <div>
          <p className="text-sm text-white/70">Total</p>
          <p className="font-heading text-5xl leading-none font-bold tabular-nums">
            {total}<span className="text-2xl text-white/60"> / 100</span>
          </p>
        </div>
        <p className="text-right text-sm text-white/70">{given} of 4 grades given</p>
      </div>

      <div>
        <div className="grid gap-4 sm:grid-cols-2">
          {GRADE_TYPES.map((t) => {
            const avg = averages[t.key];
            const typed = v[t.key].trim() === "" ? null : asGrade(v[t.key]);
            const differs = typed !== null && typed !== avg;
            return (
              <div key={t.key} className={cn("flex flex-col gap-2 rounded-2xl border bg-card p-4", errOf(t.key) ? "border-destructive/50" : differs && "border-amber-500/60")}>
                <Label htmlFor={t.key}>{t.label}</Label>
                <div className="flex items-baseline gap-2">
                  <Input
                    id={t.key}
                    name={t.key}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={GRADE_MAX}
                    step={0.01}
                    placeholder={avg === null ? "–" : String(avg)}
                    value={v[t.key]}
                    onChange={(ev) => setV((x) => ({ ...x, [t.key]: ev.target.value }))}
                    aria-invalid={Boolean(errOf(t.key)) || undefined}
                    aria-describedby={`${t.key}-note`}
                    className="h-11 w-28 text-lg font-medium tabular-nums"
                  />
                  <span className="text-sm text-muted-foreground">out of {GRADE_MAX}</span>
                </div>
                <div id={`${t.key}-note`} aria-live="polite">
                  {differs ? (
                    <div className="flex flex-col items-start gap-1.5 rounded-xl bg-amber-500/12 px-3 py-2 text-sm text-amber-800">
                      <p className="flex gap-2">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <span>
                          This final grade is different from the average for the semester:{" "}
                          {avg === null ? <>there is no average yet.</> : <><strong className="tabular-nums">{avg} / {GRADE_MAX}</strong>.</>}
                        </span>
                      </p>
                      {avg !== null && (
                        <button type="button" onClick={() => setV((x) => ({ ...x, [t.key]: String(avg) }))} className="font-medium underline underline-offset-4">
                          Use the average
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {avg === null ? "No average yet. " : "The semester average. "}From {SOURCE[t.key]}.
                    </p>
                  )}
                </div>
                <FieldError message={errOf(t.key)} />
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Each grade starts at the student&apos;s semester average (their % of {GRADE_MAX}) and follows it as the class work, assignments
          and exams change. Type a different value to set your own final grade; leave it empty to use the average again.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="comment">Comment</Label>
        <textarea
          id="comment"
          name="comment"
          rows={4}
          maxLength={COMMENT_MAX}
          value={v.comment}
          onChange={(ev) => setV((x) => ({ ...x, comment: ev.target.value }))}
          placeholder="How is this student doing in this subject?"
          aria-invalid={Boolean(e.comment) || undefined}
          className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        <FieldError message={e.comment} />
      </div>

      <FieldError message={e.form} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{saved ?? "Not saved by a teacher yet."}</p>
        <Button type="submit" size="lg" disabled={pending || badGrade}>{pending ? "Saving…" : "Save grades"}</Button>
      </div>
    </form>
  );
}
