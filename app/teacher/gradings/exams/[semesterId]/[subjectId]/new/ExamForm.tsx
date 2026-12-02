"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Avatar } from "@/app/_dashboard/Avatar";
import { FormCard } from "@/components/form-card";
import { FieldError } from "@/components/form-message";
import { useSavedRedirect } from "@/components/use-saved-redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AssignmentStudent } from "@/lib/assignment";
import { scoreAverage } from "@/lib/assignment-shared";
import { EXAM_COMMENT_MAX, EXAM_KINDS, EXAM_MAX_SCORE, examName, examTakenMessage, isExamKind, type ExamFormState } from "@/lib/exam-shared";
import { cn } from "@/lib/utils";
import { createExamAction, updateExamAction } from "../../../actions";

type Props = {
  semesterId: number;
  subjectId: number;
  examId?: number;
  subject: string;
  period: { year: number; semester: number };
  students: AssignmentStudent[];
  initial: Record<string, string>;
  taken: Partial<Record<string, string>>; // kinds held by the subject's other exam → its edit page
};

// Registers an exam, or edits one when examId is given. Controlled, so the live name, average and inputs survive
// React's form reset after the action. The name isn't posted: the server builds it from the subject, kind and period.
export function ExamForm({ semesterId, subjectId, examId, subject, period, students, initial, taken }: Props) {
  const list = `/teacher/gradings/exams/${semesterId}/${subjectId}`;
  const savedRedirect = useSavedRedirect(list);
  const [v, setV] = useState<Record<string, string>>(initial);
  const [state, action, pending] = useActionState(async (prev: ExamFormState, fd: FormData) => {
    const r = examId ? await updateExamAction(semesterId, subjectId, examId, prev, fd) : await createExamAction(semesterId, subjectId, prev, fd);
    if (!r.errors) savedRedirect(r.message);
    return r;
  }, {});
  const e = state.errors ?? {};
  const set = (k: string) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((x) => ({ ...x, [k]: ev.target.value }));

  const kind = isExamKind(v.kind) ? v.kind : null;
  const takenHref = kind ? taken[kind] : undefined;

  // live class average over the valid scores typed so far
  const max = /^\d+$/.test(v.maxScore ?? "") && Number(v.maxScore) >= 1 ? Number(v.maxScore) : null;
  const typed = students.map((s) => {
    const raw = (v[`score-${s.id}`] ?? "").trim();
    return /^\d+$/.test(raw) && (max === null || Number(raw) <= max) ? Number(raw) : null;
  });
  const { avg, n } = scoreAverage(typed);
  const pct = avg !== null && max ? Math.round((avg / max) * 100) : null;

  return (
    <form action={action}>
      <FormCard
        footer={
          <Button type="submit" size="lg" disabled={pending || Boolean(takenHref)}>
            {examId ? (pending ? "Saving…" : "Save changes") : pending ? "Registering…" : "Register exam"}
          </Button>
        }
      >
        <FieldError message={e.form} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Exam name</Label>
          <Input id="name" value={kind ? examName(subject, kind, period) : "Choose Midterm or Final"} readOnly aria-describedby="name-note" className="bg-muted/50 text-foreground read-only:cursor-default" />
          <p id="name-note" className="text-sm text-muted-foreground">Set from the subject, the exam and the semester.</p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Exam</legend>
          <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
            {EXAM_KINDS.map((k) => (
              <label
                key={k.key}
                className="flex cursor-pointer items-center justify-center rounded-xl border border-input px-4 py-2.5 font-medium text-muted-foreground transition-colors hover:bg-muted has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
              >
                <input type="radio" name="kind" value={k.key} checked={v.kind === k.key} onChange={() => setV((x) => ({ ...x, kind: k.key }))} className="sr-only" required />
                {k.label}
              </label>
            ))}
          </div>
          {takenHref && kind ? (
            <p role="alert" className="text-sm text-destructive">
              {examTakenMessage(subject, kind, period)}{" "}
              <Link href={takenHref} className="font-medium underline underline-offset-4">Edit the {kind} exam</Link>
            </p>
          ) : (
            <FieldError message={e.kind} />
          )}
        </fieldset>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="heldOn">Date</Label>
            <Input id="heldOn" name="heldOn" type="date" value={v.heldOn ?? ""} onChange={set("heldOn")} min="2000-01-01" max="2100-12-31" required aria-invalid={Boolean(e.heldOn) || undefined} />
            <FieldError message={e.heldOn} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="maxScore">Maximum points</Label>
            <Input id="maxScore" name="maxScore" type="number" inputMode="numeric" min={1} max={EXAM_MAX_SCORE} step={1} value={v.maxScore ?? ""} onChange={set("maxScore")} placeholder="e.g. 100" required aria-invalid={Boolean(e.maxScore) || undefined} />
            <FieldError message={e.maxScore} />
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-sidebar px-6 py-5 text-white" aria-live="polite">
          <div>
            <p className="text-sm text-white/70">Class average</p>
            <p className="font-heading text-5xl leading-none font-bold tabular-nums">
              {avg ?? "–"}<span className="text-2xl text-white/60"> / {max ?? "–"}</span>
            </p>
          </div>
          <div className="text-right text-sm text-white/70">
            {pct !== null && <p className="font-heading text-2xl font-bold text-white tabular-nums">{pct}%</p>}
            <p>{n} of {students.length} student{students.length === 1 ? "" : "s"} scored</p>
          </div>
        </div>

        <section aria-labelledby="students" className="flex flex-col gap-3">
          <div>
            <h2 id="students" className="font-heading text-xl font-bold">Students</h2>
            <p className="text-sm text-muted-foreground">Scores and comments are optional: leave them empty and add them later by editing the exam.</p>
          </div>
          {students.length === 0 ? (
            <p className="rounded-2xl bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">No students in the batches assigned to this subject.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border/70 rounded-2xl border border-border/70">
              {students.map((s) => {
                const key = `score-${s.id}`, note = `comment-${s.id}`;
                return (
                  <li key={s.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3", (e[key] || e[note]) && "bg-destructive/5")}>
                    <Avatar src={s.hasPhoto ? `/teacher/students/${s.id}/photo` : null} className="size-11" />
                    <span className="min-w-0 flex-1">
                      <label htmlFor={key} className="block truncate font-medium">{s.name}</label>
                      <span className="block truncate text-sm text-muted-foreground">{s.batch}</span>
                    </span>
                    <span className="flex items-baseline gap-2">
                      <Input
                        id={key}
                        name={key}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={max ?? EXAM_MAX_SCORE}
                        step={1}
                        placeholder="–"
                        value={v[key] ?? ""}
                        onChange={set(key)}
                        aria-invalid={Boolean(e[key]) || undefined}
                        aria-describedby={`${key}-max`}
                        className="h-10 w-20 text-right text-base font-medium tabular-nums"
                      />
                      <span id={`${key}-max`} className="w-12 text-sm text-muted-foreground">/ {max ?? "–"}</span>
                    </span>
                    {e[key] && <span className="basis-full"><FieldError message={e[key]} /></span>}
                    <label htmlFor={note} className="sr-only">Comment for {s.name} (optional)</label>
                    <textarea
                      id={note}
                      name={note}
                      rows={1}
                      maxLength={EXAM_COMMENT_MAX}
                      placeholder="Comment (optional)"
                      value={v[note] ?? ""}
                      onChange={set(note)}
                      aria-invalid={Boolean(e[note]) || undefined}
                      className="basis-full resize-y rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    />
                    {e[note] && <span className="basis-full"><FieldError message={e[note]} /></span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </FormCard>
    </form>
  );
}
