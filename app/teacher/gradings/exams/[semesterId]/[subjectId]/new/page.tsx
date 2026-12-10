import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/BackLink";
import { LottiePlayer } from "@/components/lottie-player";
import { PageHeader } from "@/components/page-header";
import { FormSkeleton, HeaderSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { periodLabel } from "@/lib/academic-semester";
import { assignmentStudents, assignmentSubject } from "@/lib/assignment";
import { todayIso } from "@/lib/dates";
import { listExams } from "@/lib/exam";
import { EXAM_KINDS } from "@/lib/exam-shared";
import { requireTeacher, teaches } from "@/lib/grading";
import { FreshOnReturn } from "@/components/fresh-on-return";
import { ExamForm } from "./ExamForm";

type Params = { semesterId: string; subjectId: string };

export default function Page({ params }: { params: Promise<Params> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-3xl"><HeaderSkeleton /><FormSkeleton fields={["Exam name", "Exam", "Date", "Maximum points"]} /></main>}>
      <Register params={params} />
    </Suspense>
  );
}

// params and the session are request-time data, so they sit under Suspense (cacheComponents).
async function Register({ params }: { params: Promise<Params> }) {
  const [{ teacherId }, p] = await Promise.all([requireTeacher(), params]);
  const semesterId = Number(p.semesterId), subjectId = Number(p.subjectId);
  if (!Number.isInteger(semesterId) || !Number.isInteger(subjectId) || !(await teaches(semesterId, subjectId, teacherId))) notFound();
  const [head, { batches, students }, exams] = await Promise.all([
    assignmentSubject(semesterId, subjectId), assignmentStudents(semesterId, subjectId), listExams(semesterId, subjectId),
  ]);
  if (!head) notFound();
  const list = `/teacher/gradings/exams/${semesterId}/${subjectId}`;
  const taken = Object.fromEntries(exams.map((e) => [e.kind, `${list}/${e.id}/edit`]));
  // the one kind still free is picked already
  const free = EXAM_KINDS.filter((k) => !taken[k.key]);

  return (
    <main className="mx-auto max-w-3xl">
      <PageHeader
        title="Register exam"
        description={`${head.subject}, ${periodLabel(head.period)}`}
        action={<BackLink href={list} label={`Back to ${head.subject} exams`} />}
      />
      {batches === 0 ? (
        <Empty lottie="business-plan" title={`${head.subject} has no batch yet`}>
          <p className="mt-2 max-w-md text-muted-foreground">
            Exams score the students of the batches assigned to this subject in this semester. Once an admin assigns a
            batch to it, come back to register the exam.
          </p>
          <Button asChild size="lg" className="mt-6"><Link href={list}><ArrowLeft aria-hidden="true" />Back to exams</Link></Button>
        </Empty>
      ) : free.length === 0 ? (
        <Empty lottie="get-things-done" title="Both exams are already registered">
          <p className="mt-2 max-w-md text-muted-foreground">
            {head.subject} already has its midterm and final exam for {periodLabel(head.period)}. Each semester has only one of each: edit them instead.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {exams.map((e) => (
              <Button key={e.id} asChild variant="outline" size="lg">
                <Link href={`${list}/${e.id}/edit`}><Pencil aria-hidden="true" />Edit the {e.kind} exam</Link>
              </Button>
            ))}
          </div>
        </Empty>
      ) : (
        <FreshOnReturn><ExamForm
          // Next keeps a visited page's state: a fresh form once the registered exams change
          key={exams.map((e) => `${e.id}${e.kind}`).join()}
          semesterId={semesterId}
          subjectId={subjectId}
          subject={head.subject}
          period={head.period}
          students={students}
          taken={taken}
          initial={{ heldOn: todayIso(), kind: free.length === 1 ? free[0].key : "" }}
        /></FreshOnReturn>
      )}
    </main>
  );
}

function Empty({ lottie, title, children }: { lottie: "business-plan" | "get-things-done"; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby="empty" className="flex flex-col items-center rounded-[1.75rem] border border-border/70 bg-card px-6 py-12 text-center">
      <LottiePlayer name={lottie} className={lottie === "business-plan" ? "-mt-8 -mb-4 size-56" : "aspect-[1100/1000] w-56"} />
      <h2 id="empty" className="mt-2 font-heading text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
