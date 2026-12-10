import { CalendarDays, ChevronRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/BackLink";
import { EmptyAnimation } from "@/components/empty-animation";
import { PageHeader } from "@/components/page-header";
import { FormSkeleton, HeaderSkeleton } from "@/components/skeletons";
import { periodLabel } from "@/lib/academic-semester";
import { teacherMeetings } from "@/lib/admin-grading";
import { requireRole } from "@/lib/auth/session";
import { meetingPending } from "@/lib/class-work";
import { cn } from "@/lib/utils";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { teaches } from "@/lib/grading";
import { RegisterWeekForm } from "./RegisterWeekForm";

type Params = { semesterId: string; teacherId: string; subjectId: string };
const panel = "rounded-[1.75rem] border border-border/70 bg-card p-6 sm:p-8";

export default function Page({ params }: { params: Promise<Params> }) {
  return (
    <Suspense fallback={<main><HeaderSkeleton /><FormSkeleton fields={["Weekly meetings"]} /></main>}>
      <Weeks params={params} />
    </Suspense>
  );
}

// The teacher's weekly meetings of the semester to pick from, and a form to register a new week under their name.
async function Weeks({ params }: { params: Promise<Params> }) {
  const [, p] = await Promise.all([requireRole("admin"), params]);
  const [semesterId, teacherId, subjectId] = [p.semesterId, p.teacherId, p.subjectId].map(Number);
  if (![semesterId, teacherId, subjectId].every(Number.isInteger) || !(await teaches(semesterId, subjectId, teacherId))) notFound();
  const [[head], meetings, pendingRows] = await Promise.all([
    sql`SELECT a.year, a.semester, s.name AS subject, t.full_name AS teacher FROM academic_semesters a, subjects s, teachers t
        WHERE a.id = ${semesterId} AND s.id = ${subjectId} AND t.id = ${teacherId}`,
    teacherMeetings(teacherId, semesterId, subjectId),
    meetingPending(teacherId, semesterId),
  ]);
  const pending = new Map(pendingRows.filter((r) => r.subjectId === subjectId).map((r) => [r.meetingId, r]));
  const base = `/gradings/class-work/${semesterId}/${teacherId}/${subjectId}`;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={`${head.subject} weekly grades`}
        description={`${periodLabel(head as { year: number; semester: number })} · ${head.teacher}`}
        action={<BackLink href={`/gradings/class-work?semester=${semesterId}`} label="Back to weekly grades" />}
      />

      <section aria-labelledby="weeks" className={panel}>
        <h2 id="weeks" className="font-heading text-xl font-bold">Choose the week</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">{head.teacher}&apos;s weekly meetings this semester. Pick the one on the paper.</p>
        {meetings.length === 0 ? (
          <div className="py-6 text-center text-muted-foreground">
            <EmptyAnimation />
            No weekly meeting yet. Register the first one below.
          </div>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {meetings.map((m) => {
              const due = pending.get(m.id);
              return (
              <li key={m.id}>
                <Link
                  href={`${base}/${m.id}`}
                  className="group flex items-center gap-4 rounded-2xl px-2 py-3 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", due ? "bg-amber-500/12 text-amber-600" : "bg-success/12 text-success")}>
                    {due ? <TriangleAlert className="size-5" aria-hidden="true" /> : <CalendarDays className="size-5" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {formatDate(m.heldOn)} · {m.marks ? `${m.marks} student${m.marks === 1 ? "" : "s"} with marks` : "No marks yet"}
                      {m.assignments > 0 && ` · ${m.assignments} assignment${m.assignments === 1 ? "" : "s"}`}
                    </span>
                    {due && (
                      <span className="block text-sm font-medium text-amber-700">
                        Pending grades: {[
                          due.attendance && `${due.attendance} missing attendance`,
                          due.participation && `${due.participation} missing participation`,
                          due.assignments && `${due.assignments} missing an assignment score`,
                        ].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="new-week">
        <h2 id="new-week" className="mb-3 font-heading text-xl font-bold">Register a new week</h2>
        <RegisterWeekForm semesterId={semesterId} teacherId={teacherId} subjectId={subjectId} teacher={head.teacher as string} base={base} />
      </section>
    </main>
  );
}
