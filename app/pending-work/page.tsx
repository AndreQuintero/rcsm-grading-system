import { BookOpen, CalendarDays, CalendarRange, CheckCircle2, ClipboardCheck, ClipboardList, Layers, Mail, UserCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Avatar } from "@/app/_dashboard/Avatar";
import { SemesterSelect } from "@/app/_dashboard/SemesterSelect";
import { LottiePlayer } from "@/components/lottie-player";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { periodLabel } from "@/lib/academic-semester";
import { requireRole } from "@/lib/auth/session";
import { batchPeriod } from "@/lib/batch";
import { periodKey, pickDefault, semesterChoices } from "@/lib/dashboard";
import { formatDate, todayIso } from "@/lib/dates";
import { GRADE_TYPES } from "@/lib/grading-shared";
import { semesterPending, type PendingSubject } from "@/lib/pending-work";
import { cn } from "@/lib/utils";

type SearchParams = { semester?: string };
const panel = "rounded-[1.75rem] border border-border/70 bg-card";
const plural = (n: number, w: string) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;

export default function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<PendingSkeleton />}>
      <PendingWork searchParams={searchParams} />
    </Suspense>
  );
}

// Admin only. ?semester=<id>; default = the semester running today, else the latest started (pickDefault).
async function PendingWork({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireRole("admin");
  const [sp, choices] = await Promise.all([searchParams, semesterChoices()]);
  const selected = choices.find((c) => String(c.id) === sp.semester) ?? pickDefault(choices);
  const teachers = selected ? await semesterPending(selected.id) : [];
  const nowKey = periodKey(batchPeriod(todayIso()));
  const subjects = new Set(teachers.flatMap((t) => t.subjects.map((s) => s.id))).size;
  const items = teachers.reduce((n, t) => n + t.pending, 0);
  const caughtUp = teachers.filter((t) => t.pending === 0).length;

  const stats: { label: string; value: number; icon: LucideIcon; tint: string }[] = [
    { label: "Teachers", value: teachers.length, icon: Users, tint: "bg-primary/10 text-primary" },
    { label: "Subjects", value: subjects, icon: BookOpen, tint: "bg-sidebar/8 text-sidebar" },
    { label: "Pending items", value: items, icon: ClipboardList, tint: "bg-amber-500/12 text-amber-700" },
    { label: "All caught up", value: caughtUp, icon: UserCheck, tint: "bg-success/12 text-success" },
  ];

  return (
    <main className="flex flex-col gap-8">
      <section aria-labelledby="pending-work" className={panel}>
        <div className="grid items-center gap-6 px-6 pt-8 pb-6 sm:px-10 md:grid-cols-[1fr_auto]">
          <div className="flex min-w-0 flex-col gap-6">
            <div>
              <h1 id="pending-work" className="font-heading text-2xl font-bold sm:text-3xl">Pending work</h1>
              <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                What each teacher of the semester still has to do, subject by subject: subjects without a batch, weekly meetings
                with students missing attendance, participation or an assignment score, and students missing final grades.
              </p>
            </div>
            {selected && (
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Semester</p>
                  <p className="font-heading text-3xl font-bold sm:text-4xl">{periodLabel(selected)}</p>
                </div>
                <SemesterSelect basePath="/pending-work" value={selected.id} choices={choices.map((c) => ({ id: c.id, label: periodLabel(c), current: periodKey(c) === nowKey }))} />
              </div>
            )}
          </div>
          <LottiePlayer name="get-things-done" className="hidden aspect-[1100/1000] w-60 md:block lg:w-72" />
        </div>
        {selected && (
          <dl className="grid grid-cols-2 overflow-hidden rounded-b-[1.75rem] border-t border-border/70 lg:grid-cols-4">
            {stats.map((s, i) => (
              <div key={s.label} className={cn("flex flex-col gap-3 border-border/70 px-6 py-6 sm:px-8", i % 2 === 0 && "border-r", i === 1 && "lg:border-r", i < 2 && "border-b lg:border-b-0")}>
                <dt className="flex items-center gap-2.5 text-sm text-muted-foreground">
                  <span className={cn("grid size-8 place-items-center rounded-lg", s.tint)}><s.icon className="size-4" aria-hidden="true" /></span>
                  {s.label}
                </dt>
                <dd className="font-heading text-3xl font-bold tabular-nums sm:text-4xl">{s.value.toLocaleString("en-US")}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {!selected ? (
        <Empty title="No semesters yet" text="Register an academic semester and add its teachers; their pending work shows up here." href="/academic-semesters/new" action="Register a semester" />
      ) : teachers.length === 0 ? (
        <Empty title="No teachers in this semester" text={`${periodLabel(selected)} has no teacher with a subject yet. Add teachers and their subjects to the semester.`} href={`/academic-semesters/${selected.id}/edit`} action="Edit the semester" />
      ) : (
        teachers.map((t) => (
          <section key={t.id} aria-labelledby={`teacher-${t.id}`} className={cn(panel, "p-6 sm:p-8")}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <Avatar src={t.hasPhoto ? `/teachers/${t.id}/photo` : null} className="size-14 sm:size-16" />
                <div className="min-w-0">
                  <h2 id={`teacher-${t.id}`} className="truncate font-heading text-xl font-bold">{t.name}</h2>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <a href={`mailto:${t.email}`} className="inline-flex min-w-0 items-center gap-1.5 underline-offset-4 hover:text-foreground hover:underline">
                      <Mail className="size-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{t.email}</span>
                    </a>
                    <span>{t.age} years old</span>
                    <span>{plural(t.subjects.length, "subject")}</span>
                  </p>
                </div>
              </div>
              {t.pending ? (
                <span className="rounded-full bg-amber-500/12 px-3 py-1 text-sm font-medium text-amber-700">{plural(t.pending, "pending item")}</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success/12 px-3 py-1 text-sm font-medium text-success">
                  <CheckCircle2 className="size-4" aria-hidden="true" />All caught up
                </span>
              )}
            </div>
            <ul className="grid gap-4 md:grid-cols-2">
              {t.subjects.map((s) => <SubjectCard key={s.id} subject={s} semesterId={selected.id} />)}
            </ul>
          </section>
        ))
      )}
    </main>
  );
}

function SubjectCard({ subject: s, semesterId }: { subject: PendingSubject; semesterId: number }) {
  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-border/70 p-5">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 truncate font-heading text-lg font-bold">{s.name}</h3>
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {s.batches ? `${s.complete} of ${s.students} fully graded` : "No batch"}
          </span>
        </div>
        {s.batches > 0 && (
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span className="block h-full rounded-full bg-success" style={{ width: `${s.students ? (s.complete / s.students) * 100 : 0}%` }} />
          </span>
        )}
      </div>
      {s.pending === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-success/10 p-3 text-sm font-medium text-success">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />Nothing pending
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {s.batches === 0 && (
            <Item icon={Layers} tint="text-primary" title="No batch assigned yet">
              Its students show up once a batch is assigned.{" "}
              <Link href={`/academic-semesters/${semesterId}/batches`} className="font-medium text-primary underline-offset-4 hover:underline">Assign batches</Link>
            </Item>
          )}
          {s.meetings.map((w) => (
            <Item key={w.meetingId} icon={CalendarDays} tint="text-success" title={`${w.meeting}: ${plural(w.students, "student")} missing marks`}>
              {[
                formatDate(w.heldOn),
                w.attendance && `${w.attendance} without attendance`,
                w.participation && `${w.participation} without participation`,
                w.assignments && `${w.assignments} without an assignment score`,
              ].filter(Boolean).join(" · ")}
            </Item>
          ))}
          {s.missing && (
            <Item icon={ClipboardCheck} tint="text-amber-700" title={`${plural(s.missing.students, "student")} missing final grades`}>
              {GRADE_TYPES.filter((g) => s.missing!.byType[g.key]).map((g) => `${s.missing!.byType[g.key]} without ${g.label.toLowerCase()}`).join(", ")}
            </Item>
          )}
        </ul>
      )}
    </li>
  );
}

function Item({ icon: Icon, tint, title, children }: { icon: LucideIcon; tint: string; title: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-xl bg-muted/50 p-3">
      <Icon className={cn("mt-0.5 size-4 shrink-0", tint)} aria-hidden="true" />
      <span className="text-sm">
        <span className="block font-medium">{title}</span>
        <span className="block text-muted-foreground">{children}</span>
      </span>
    </li>
  );
}

function Empty({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <section aria-labelledby="no-pending" className={cn(panel, "flex flex-col items-center px-6 py-10 text-center")}>
      <LottiePlayer name="calendar-booking" className="aspect-[16/9] w-64" />
      <h2 id="no-pending" className="mt-2 font-heading text-2xl font-bold">{title}</h2>
      <p className="mt-2 max-w-md text-muted-foreground">{text}</p>
      <Button asChild size="lg" className="mt-6">
        <Link href={href}><CalendarRange aria-hidden="true" />{action}</Link>
      </Button>
    </section>
  );
}

function PendingSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <span role="status" className="sr-only">Loading</span>
      <Skeleton className="h-80 rounded-[1.75rem]" />
      <Skeleton className="h-96 rounded-[1.75rem]" />
      <Skeleton className="h-64 rounded-[1.75rem]" />
    </div>
  );
}
