import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/BackLink";
import { EmptyAnimation } from "@/components/empty-animation";
import { PageHeader } from "@/components/page-header";
import { FormSkeleton, HeaderSkeleton } from "@/components/skeletons";
import { GENERIC_ASSIGNMENT, GENERIC_MAX, genericAssignment } from "@/lib/admin-grading";
import { requireRole } from "@/lib/auth/session";
import { getMeeting, meetingAssignmentCount, meetingStudents } from "@/lib/class-work";
import { sql } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { teaches } from "@/lib/grading";
import { WeekForm } from "./WeekForm";

type Params = { semesterId: string; teacherId: string; subjectId: string; meetingId: string };

export default function Page({ params }: { params: Promise<Params> }) {
  return (
    <Suspense fallback={<main><HeaderSkeleton /><FormSkeleton fields={["Students"]} /></main>}>
      <Week params={params} />
    </Suspense>
  );
}

async function Week({ params }: { params: Promise<Params> }) {
  const [, p] = await Promise.all([requireRole("admin"), params]);
  const [semesterId, teacherId, subjectId, meetingId] = [p.semesterId, p.teacherId, p.subjectId, p.meetingId].map(Number);
  if (![semesterId, teacherId, subjectId, meetingId].every(Number.isInteger) || !(await teaches(semesterId, subjectId, teacherId))) notFound();
  const m = await getMeeting(teacherId, meetingId);
  if (!m || m.semesterId !== semesterId) notFound();
  const [students, generic, count, [head]] = await Promise.all([
    meetingStudents(m.id, semesterId, subjectId),
    genericAssignment(m.id, subjectId),
    meetingAssignmentCount(m.id, subjectId),
    sql`SELECT s.name AS subject, t.full_name AS teacher FROM subjects s, teachers t WHERE s.id = ${subjectId} AND t.id = ${teacherId}`,
  ]);
  const back = `/gradings/class-work/${semesterId}/${teacherId}/${subjectId}`;
  const others = count - (generic ? 1 : 0);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={`${m.name} · ${head.subject}`}
        description={`${formatDate(m.heldOn)} · ${head.teacher}`}
        action={<BackLink href={back} label="Back to the weeks" />}
      />
      {students.length === 0 ? (
        <section className="rounded-[1.75rem] border border-border/70 bg-card px-6 py-10 text-center text-muted-foreground">
          <EmptyAnimation />
          This subject has no students yet: assign a batch to it on the academic semester (Assign batches).
        </section>
      ) : (
        <WeekForm
          ids={{ semesterId, teacherId, subjectId, meetingId }}
          back={back}
          maxScore={generic?.maxScore ?? GENERIC_MAX}
          note={`The assignments score is kept on the week's "${GENERIC_ASSIGNMENT}" assignment, created on the first save.${
            others > 0 ? ` This week also has ${others} other assignment${others === 1 ? "" : "s"} registered by the teacher: the week's score adds up the points of all of them.` : ""}`}
          students={students.map((s) => ({
            id: s.id, name: s.name, hasPhoto: s.hasPhoto, batch: s.batch, attendance: s.marks.attendance,
            participation: s.marks.participation, assignments: generic?.scores[s.id] ?? null,
          }))}
        />
      )}
    </main>
  );
}
