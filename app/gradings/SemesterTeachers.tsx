import { BookOpen, CalendarRange, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/app/_dashboard/Avatar";
import { SemesterSelect } from "@/app/_dashboard/SemesterSelect";
import { LottiePlayer } from "@/components/lottie-player";
import { Button } from "@/components/ui/button";
import { periodLabel } from "@/lib/academic-semester";
import { semesterGradingTeachers } from "@/lib/admin-grading";
import { requireRole } from "@/lib/auth/session";
import { batchPeriod } from "@/lib/batch";
import { periodKey, pickDefault, semesterChoices } from "@/lib/dashboard";
import { todayIso } from "@/lib/dates";

const panel = "rounded-[1.75rem] border border-border/70 bg-card";
const plural = (n: number, w: string, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;

// The semester picker and one panel per teacher of the semester with a card per subject they teach. Final grades are
// shared by a subject's teachers, so a subject with two teachers shows under both and opens the same page.
export async function SemesterTeachers({ kind, semester }: { kind: "final" | "class-work"; semester?: string }) {
  await requireRole("admin");
  const base = `/gradings/${kind}`;
  const choices = await semesterChoices();
  const selected = choices.find((c) => String(c.id) === semester) ?? pickDefault(choices);
  if (!selected)
    return <Empty title="No semesters yet" text="Register an academic semester with its teachers and subjects first." href="/academic-semesters/new" action="Register a semester" />;

  const teachers = await semesterGradingTeachers(selected.id);
  const nowKey = periodKey(batchPeriod(todayIso()));
  const href = (teacherId: number, subjectId: number) =>
    kind === "final" ? `${base}/${selected.id}/${subjectId}` : `${base}/${selected.id}/${teacherId}/${subjectId}`;

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-bold">{periodLabel(selected)}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {plural(teachers.length, "teacher")} this semester. Choose a subject under its teacher.
          </p>
        </div>
        <SemesterSelect basePath={base} value={selected.id} choices={choices.map((c) => ({ id: c.id, label: periodLabel(c), current: periodKey(c) === nowKey }))} />
      </div>

      {teachers.length === 0 ? (
        <Empty title="No teachers in this semester" text={`${periodLabel(selected)} has no teacher with a subject yet.`} href={`/academic-semesters/${selected.id}/edit`} action="Edit the semester" />
      ) : (
        <div className="flex flex-col gap-6">
          {teachers.map((t) => (
            <section key={t.id} aria-labelledby={`teacher-${t.id}`} className={`${panel} p-6 sm:p-8`}>
              <div className="mb-5 flex min-w-0 items-center gap-4">
                <Avatar src={t.hasPhoto ? `/teachers/${t.id}/photo` : null} className="size-14" />
                <div className="min-w-0">
                  <h3 id={`teacher-${t.id}`} className="truncate font-heading text-xl font-bold">{t.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {plural(t.subjects.length, "subject")}
                    {kind === "class-work" && ` · ${plural(t.meetings, "weekly meeting")}`}
                  </p>
                </div>
              </div>
              <ul className="grid gap-4 md:grid-cols-2">
                {t.subjects.map((s) => {
                  const pct = s.students ? Math.round((s.complete / s.students) * 100) : 0;
                  return (
                    <li key={s.id}>
                      <Link
                        href={href(t.id, s.id)}
                        className="group flex h-full flex-col gap-4 rounded-2xl border border-border/70 p-5 outline-none transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_12px_32px_-16px_rgba(46,99,207,0.35)] focus-visible:ring-3 focus-visible:ring-ring/40"
                      >
                        <div className="flex items-start gap-4">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                            <BookOpen className="size-5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-heading text-lg font-bold leading-tight">{s.name}</h4>
                            <p className="mt-0.5 text-sm text-muted-foreground">
                              {s.batches ? `${plural(s.batches, "batch", "batches")}, ${plural(s.students, "student")}` : "No batch assigned yet"}
                            </p>
                          </div>
                          <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </div>
                        {kind === "final" && s.students > 0 && (
                          <div>
                            <div className="mb-1.5 flex justify-between text-sm">
                              <span className="text-muted-foreground">Fully graded</span>
                              <span className="font-medium tabular-nums">{s.complete} of {s.students}</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                              <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function Empty({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <section className={`${panel} flex flex-col items-center px-6 py-10 text-center`}>
      <LottiePlayer name="calendar-booking" className="aspect-[16/9] w-64" />
      <h2 className="mt-2 font-heading text-2xl font-bold">{title}</h2>
      <p className="mt-2 max-w-md text-muted-foreground">{text}</p>
      <Button asChild size="lg" className="mt-6">
        <Link href={href}><CalendarRange aria-hidden="true" />{action}</Link>
      </Button>
    </section>
  );
}
