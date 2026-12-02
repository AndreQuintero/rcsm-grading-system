import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/app/_dashboard/Avatar";
import { BackLink } from "@/app/BackLink";
import { PageHeader } from "@/components/page-header";
import { AttendanceBadge } from "@/components/records/ClassWorkAverages";
import { StatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { periodLabel } from "@/lib/academic-semester";
import { getMeeting, meetingStudentAssignments, meetingStudents } from "@/lib/class-work";
import { formatDate } from "@/lib/dates";
import { studentExams } from "@/lib/exam";
import { examKindLabel } from "@/lib/exam-shared";
import { requireTeacher, teaches } from "@/lib/grading";
import { getSubject } from "@/lib/subject";

type Params = { meetingId: string; studentId: string };
const panel = "rounded-[1.75rem] border border-border/70 bg-card p-6 sm:p-8";
const link = "text-sm font-medium text-primary underline-offset-4 hover:underline";

// The teacher's comment, or a quiet note that there is none.
function Comment({ text }: { text: string | null }) {
  return text
    ? <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm whitespace-pre-line"><span className="sr-only">Teacher&apos;s comment: </span>{text}</p>
    : <p className="text-sm text-muted-foreground">No comment.</p>;
}

export default function Page({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ subject?: string }> }) {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6">
      <Suspense fallback={<div className="flex flex-col gap-6" aria-busy="true"><span role="status" className="sr-only">Loading</span><Skeleton className="h-16 w-80 rounded-xl" /><Skeleton className="h-56 rounded-[1.75rem]" /></div>}>
        <Student params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// One student's class work in this weekly meeting and subject. Entering the marks comes in a later step.
async function Student({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ subject?: string }> }) {
  const [{ teacherId }, p, sp] = await Promise.all([requireTeacher(), params, searchParams]);
  const [meetingId, studentId, subjectId] = [p.meetingId, p.studentId, sp.subject ?? ""].map(Number);
  if (![meetingId, studentId, subjectId].every((n) => Number.isInteger(n) && n > 0)) notFound();
  const m = await getMeeting(teacherId, meetingId);
  if (!m || !(await teaches(m.semesterId, subjectId, teacherId))) notFound();
  const [[s], sub, assignments, exams] = await Promise.all([
    meetingStudents(m.id, m.semesterId, subjectId, studentId), getSubject(subjectId), meetingStudentAssignments(m.id, subjectId, studentId),
    studentExams(m.semesterId, subjectId, studentId),
  ]);
  if (!s || !sub) notFound();
  const subject = sub.name as string;
  // the student's % in each exam scored, and their mean (exams can have different maximum points)
  const pcts = exams.filter((e) => e.score !== null).map((e) => Math.round((e.score! / e.maxScore) * 100));
  const examAvg = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;

  return (
    <>
      <PageHeader
        title={s.name}
        description={`${subject} · ${m.name}, ${formatDate(m.heldOn)} · ${periodLabel(m.period)}`}
        action={<BackLink href={`/teacher/gradings/class-work/${m.id}?subject=${subjectId}`} label={`Back to ${m.name}`} />}
      />
      <section aria-labelledby="student" className={panel}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Avatar src={s.hasPhoto ? `/teacher/students/${s.id}/photo` : null} className="size-20 ring-4 ring-accent" />
          <div className="min-w-0">
            <h2 id="student" className="font-heading text-2xl font-bold leading-tight">{s.name}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{s.batch} <StatusBadge status={s.status} /></p>
          </div>
        </div>
        <dl className="mt-6 grid gap-4 border-t border-border/70 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-muted-foreground">Attendance</dt><dd className="mt-1"><AttendanceBadge value={s.marks.attendance} /></dd></div>
          <div><dt className="text-sm text-muted-foreground">Assignments and Activities</dt><dd className="mt-1 font-heading text-2xl font-bold tabular-nums">{s.marks.assignments === null ? "–" : `${s.marks.assignments}%`}<span className="text-sm font-medium text-muted-foreground"> earned</span></dd></div>
          <div><dt className="text-sm text-muted-foreground">Participation</dt><dd className="mt-1 font-heading text-2xl font-bold tabular-nums">{s.marks.participation ?? "–"}<span className="text-sm font-medium text-muted-foreground"> / 100</span></dd></div>
          <div><dt className="text-sm text-muted-foreground">Midterm &amp; final exam</dt><dd className="mt-1 font-heading text-2xl font-bold tabular-nums">{examAvg === null ? "–" : `${examAvg}%`}<span className="text-sm font-medium text-muted-foreground"> average</span></dd></div>
        </dl>
      </section>

      <section aria-labelledby="assignments" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="assignments" className="font-heading text-xl font-bold">Assignments and Activities</h2>
          <Link href={`/teacher/assignments/${m.semesterId}/${subjectId}?meeting=${m.id}`} className={link}>Open this week&apos;s assignments</Link>
        </div>
        {assignments.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No assignments registered for {m.name} in {subject} yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col divide-y divide-border/70">
            {assignments.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">{a.name}</span>
                  <span className="tabular-nums">
                    {a.score === null ? <span className="text-sm text-muted-foreground">Not scored</span> : <><span className="font-medium">{a.score}</span><span className="text-sm text-muted-foreground"> / {a.maxScore}</span></>}
                  </span>
                </div>
                <Comment text={a.comment} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="participation" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="participation" className="font-heading text-xl font-bold">Participation</h2>
          <Link href={`/teacher/gradings/class-work/${m.id}/participation?subject=${subjectId}`} className={link}>Edit participation</Link>
        </div>
        <p className="mt-3 font-heading text-3xl font-bold tabular-nums">
          {s.marks.participation ?? "–"}<span className="text-base font-medium text-muted-foreground"> / 100</span>
        </p>
        <div className="mt-3"><Comment text={s.marks.participationComment ?? null} /></div>
      </section>

      <section aria-labelledby="exams" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="exams" className="font-heading text-xl font-bold">Midterm &amp; final exam</h2>
            <p className="text-sm text-muted-foreground">For the whole semester, not only this week.</p>
          </div>
          <Link href={`/teacher/gradings/exams/${m.semesterId}/${subjectId}`} className={link}>Open the exams</Link>
        </div>
        {exams.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No exams registered for {subject} in {periodLabel(m.period)} yet.</p>
        ) : (
          <>
            <p className="mt-3 font-heading text-3xl font-bold tabular-nums">
              {examAvg === null ? "–" : `${examAvg}%`}<span className="text-base font-medium text-muted-foreground"> average</span>
            </p>
            <ul className="mt-2 flex flex-col divide-y divide-border/70">
              {exams.map((e) => (
                <li key={e.id} className="flex flex-col gap-2 py-3">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-medium">{examKindLabel(e.kind)} exam <span className="text-sm font-normal text-muted-foreground">· {formatDate(e.heldOn)}</span></span>
                    <span className="tabular-nums">
                      {e.score === null ? <span className="text-sm text-muted-foreground">Not scored</span> : <><span className="font-medium">{e.score}</span><span className="text-sm text-muted-foreground"> / {e.maxScore} ({Math.round((e.score / e.maxScore) * 100)}%)</span></>}
                    </span>
                  </div>
                  <Comment text={e.comment} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
