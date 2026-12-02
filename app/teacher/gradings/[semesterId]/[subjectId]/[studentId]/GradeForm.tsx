"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/form-message";
import { useSavedRedirect } from "@/components/use-saved-redirect";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { COMMENT_MAX, GRADE_MAX, GRADE_TYPES, gradeTotal, type GradeFormState, type GradeKey, type Grades } from "@/lib/grading-shared";
import { saveGradesAction } from "../../../actions";

type Props = { semesterId: number; subjectId: number; studentId: number; grades: Grades; comment: string; saved: string | null };

// Where each grade comes from (lib/final-grades.ts works them out).
const SOURCE: Record<GradeKey, string> = {
  attendance: "Weekly attendance: present or late out of the weeks taken (excused left out).",
  assignments: "Average % earned in each weekly meeting's assignments.",
  participation: "Average of the weekly participation scores (0–100).",
  exams: "Average % earned in the midterm and final exam.",
};

// The 4 grades are worked out from class work, assignments and exams, so they are shown read-only; the teacher only
// writes a comment. Controlled, so the comment survives React's form reset after the action.
export function GradeForm({ semesterId, subjectId, studentId, grades, comment, saved }: Props) {
  const [text, setText] = useState(comment);
  // after a save, back to the subject's students
  const savedRedirect = useSavedRedirect(`/teacher/gradings/${semesterId}/${subjectId}`);
  const [state, action, pending] = useActionState(async (prev: GradeFormState, fd: FormData) => {
    const r = await saveGradesAction(semesterId, subjectId, studentId, prev, fd);
    if (r.message) savedRedirect(r.message);
    else if (r.errors?.form) toast.error(r.errors.form);
    return r;
  }, {});
  const e = state.errors ?? {};
  const { total, given } = gradeTotal(grades);

  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4 rounded-2xl bg-sidebar px-6 py-5 text-white">
        <div>
          <p className="text-sm text-white/70">Total</p>
          <p className="font-heading text-5xl leading-none font-bold tabular-nums">
            {total}<span className="text-2xl text-white/60"> / 100</span>
          </p>
        </div>
        <p className="text-right text-sm text-white/70">{given} of 4 grades given</p>
      </div>

      <div>
        <dl className="grid gap-4 sm:grid-cols-2">
          {GRADE_TYPES.map((t) => (
            <div key={t.key} className="flex flex-col gap-1 rounded-2xl border bg-card p-4">
              <dt className="text-sm font-medium">{t.label}</dt>
              <dd className="font-heading text-3xl font-bold tabular-nums">
                {grades[t.key] ?? "–"}<span className="text-base font-medium text-muted-foreground"> / {GRADE_MAX}</span>
              </dd>
              <dd className="text-sm text-muted-foreground">{grades[t.key] === null ? "Nothing graded yet. " : ""}{SOURCE[t.key]}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-muted-foreground">
          These grades are worked out from the class work, the assignments and the midterm &amp; final exam of this semester,
          and update when those change. Each is the student&apos;s % of {GRADE_MAX}.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="comment">Comment</Label>
        <textarea
          id="comment"
          name="comment"
          rows={4}
          maxLength={COMMENT_MAX}
          value={text}
          onChange={(ev) => setText(ev.target.value)}
          placeholder="How is this student doing in this subject?"
          aria-invalid={Boolean(e.comment) || undefined}
          className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        <FieldError message={e.comment} />
      </div>

      <FieldError message={e.form} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{saved ?? "No comment saved yet."}</p>
        <Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Save comment"}</Button>
      </div>
    </form>
  );
}
