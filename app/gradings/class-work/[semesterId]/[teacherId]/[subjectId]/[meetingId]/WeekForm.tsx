"use client";

import { useActionState, useState } from "react";
import { Avatar } from "@/app/_dashboard/Avatar";
import { FormCard } from "@/components/form-card";
import { FieldError } from "@/components/form-message";
import { useSavedRedirect } from "@/components/use-saved-redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ATTENDANCE, MARK_MAX, type Attendance } from "@/lib/class-work-shared";
import { cn } from "@/lib/utils";
import { saveWeekAction } from "../../../../../actions";

type Student = { id: number; name: string; hasPhoto: boolean; batch: string; attendance: Attendance | null; participation: number | null; assignments: number | null };
type Ids = { semesterId: number; teacherId: number; subjectId: number; meetingId: number };

// The same colours as the teacher's attendance form.
const PICKED: Record<Attendance, string> = {
  present: "has-checked:border-success has-checked:bg-success/12 has-checked:text-success",
  late: "has-checked:border-amber-500 has-checked:bg-amber-500/12 has-checked:text-amber-800",
  absent: "has-checked:border-destructive has-checked:bg-destructive/10 has-checked:text-destructive",
  excused: "has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary",
};

// One week of one subject in a single form: per student the attendance (native radios, controlled), the assignments
// score and the participation score. Everything is optional; a blank clears what was there.
export function WeekForm({ ids, students, back, maxScore, note }: { ids: Ids; students: Student[]; back: string; maxScore: number; note: string }) {
  const saved = useSavedRedirect(back);
  const [att, setAtt] = useState<Record<number, Attendance | "">>(() => Object.fromEntries(students.map((s) => [s.id, s.attendance ?? ""])));
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(students.flatMap((s) => [[`asg-${s.id}`, s.assignments === null ? "" : String(s.assignments)], [`part-${s.id}`, s.participation === null ? "" : String(s.participation)]])),
  );
  const [state, action, pending] = useActionState(async (prev: { errors?: Record<string, string>; message?: string }, fd: FormData) => {
    const r = await saveWeekAction(ids.semesterId, ids.teacherId, ids.subjectId, ids.meetingId, prev, fd);
    if (!r.errors) saved(r.message);
    return r;
  }, {});
  const e = state.errors ?? {};
  const counts = ATTENDANCE.map((a) => ({ ...a, n: Object.values(att).filter((x) => x === a.key).length }));
  const score = (name: string, max: number, label: string, who: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}<span className="sr-only"> for {who}</span></span>
      <span className="flex items-baseline gap-1.5">
        <Input
          name={name}
          type="number"
          inputMode="numeric"
          min={0}
          max={max}
          step={1}
          placeholder="–"
          value={v[name]}
          onChange={(ev) => setV((x) => ({ ...x, [name]: ev.target.value }))}
          aria-invalid={Boolean(e[name]) || undefined}
          className="h-10 w-20 text-right font-medium tabular-nums"
        />
        <span className="text-sm text-muted-foreground">/ {max}</span>
      </span>
    </label>
  );

  return (
    <form action={action}>
      <FormCard
        footer={
          <>
            <Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Save week"}</Button>
            {/* fills the form only; nothing is saved until "Save week" */}
            <Button type="button" variant="outline" size="lg" disabled={pending} onClick={() => setAtt(Object.fromEntries(students.map((s) => [s.id, "present"])))}>
              Mark everyone present
            </Button>
          </>
        }
      >
        <FieldError message={e.form} />
        {Object.keys(e).some((k) => k !== "form") && <FieldError message="Some scores need fixing below." />}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-live="polite">
          {counts.map((c) => <span key={c.key}><span className="font-medium text-foreground tabular-nums">{c.n}</span> {c.label.toLowerCase()}</span>)}
        </p>
        <p className="text-sm text-muted-foreground">{note}</p>
        <ul className="flex flex-col divide-y divide-border/70 rounded-2xl border border-border/70">
          {students.map((s) => {
            const asg = `asg-${s.id}`, part = `part-${s.id}`;
            return (
              <li key={s.id} className={cn("flex flex-col gap-3 px-4 py-4", (e[asg] || e[part]) && "bg-destructive/5")}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <Avatar src={s.hasPhoto ? `/students/${s.id}/photo` : null} className="size-11" />
                  <span className="min-w-0 flex-1">
                    <span id={`st-${s.id}`} className="block truncate font-medium">{s.name}</span>
                    <span className="block truncate text-sm text-muted-foreground">{s.batch}</span>
                  </span>
                  <fieldset aria-labelledby={`st-${s.id}`} className="grid w-full grid-cols-4 gap-1.5 sm:w-auto">
                    <legend className="sr-only">Attendance</legend>
                    <input type="hidden" name={`att-${s.id}`} value={att[s.id] ?? ""} />
                    {ATTENDANCE.map((a) => (
                      <label
                        key={a.key}
                        className={cn(
                          "flex cursor-pointer items-center justify-center rounded-lg border border-input px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/40",
                          PICKED[a.key],
                        )}
                      >
                        <input type="radio" name={`pick-${s.id}`} value={a.key} checked={att[s.id] === a.key}
                          onChange={() => setAtt((p) => ({ ...p, [s.id]: a.key }))} className="sr-only" />
                        {a.label}
                      </label>
                    ))}
                  </fieldset>
                </div>
                <div className="flex flex-wrap gap-4 sm:pl-15">
                  {score(asg, maxScore, "Assignments & activities", s.name)}
                  {score(part, MARK_MAX, "Participation", s.name)}
                </div>
                <FieldError message={e[asg]} />
                <FieldError message={e[part]} />
              </li>
            );
          })}
        </ul>
      </FormCard>
    </form>
  );
}
