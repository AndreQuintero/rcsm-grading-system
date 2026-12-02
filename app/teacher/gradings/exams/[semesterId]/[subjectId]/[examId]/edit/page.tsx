import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/BackLink";
import { PageHeader } from "@/components/page-header";
import { FormSkeleton, HeaderSkeleton } from "@/components/skeletons";
import { periodLabel } from "@/lib/academic-semester";
import { assignmentStudents, assignmentSubject } from "@/lib/assignment";
import { getExam, listExams } from "@/lib/exam";
import { requireTeacher, teaches } from "@/lib/grading";
import { ExamForm } from "../../new/ExamForm";

type Params = { semesterId: string; subjectId: string; examId: string };

export default function Page({ params }: { params: Promise<Params> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-3xl"><HeaderSkeleton /><FormSkeleton fields={["Exam name", "Exam", "Date", "Maximum points"]} /></main>}>
      <Edit params={params} />
    </Suspense>
  );
}

// params and the session are request-time data, so they sit under Suspense (cacheComponents).
async function Edit({ params }: { params: Promise<Params> }) {
  const [{ teacherId }, p] = await Promise.all([requireTeacher(), params]);
  const [semesterId, subjectId, id] = [p.semesterId, p.subjectId, p.examId].map(Number);
  if (![semesterId, subjectId, id].every(Number.isInteger) || !(await teaches(semesterId, subjectId, teacherId))) notFound();
  const [head, exam, { students }, exams] = await Promise.all([
    assignmentSubject(semesterId, subjectId), getExam(semesterId, subjectId, id), assignmentStudents(semesterId, subjectId), listExams(semesterId, subjectId),
  ]);
  if (!head || !exam) notFound();
  const list = `/teacher/gradings/exams/${semesterId}/${subjectId}`;
  const initial: Record<string, string> = {
    kind: exam.kind, heldOn: exam.heldOn, maxScore: String(exam.maxScore),
    ...Object.fromEntries(Object.entries(exam.scores).map(([sid, score]) => [`score-${sid}`, String(score)])),
    ...Object.fromEntries(Object.entries(exam.comments).map(([sid, comment]) => [`comment-${sid}`, comment])),
  };

  return (
    <main className="mx-auto max-w-3xl">
      <PageHeader
        title="Edit exam"
        description={`${head.subject}, ${periodLabel(head.period)}`}
        action={<BackLink href={list} label={`Back to ${head.subject} exams`} />}
      />
      <ExamForm
        semesterId={semesterId}
        subjectId={subjectId}
        examId={exam.id}
        subject={head.subject}
        period={head.period}
        students={students}
        taken={Object.fromEntries(exams.filter((e) => e.id !== exam.id).map((e) => [e.kind, `${list}/${e.id}/edit`]))}
        initial={initial}
      />
    </main>
  );
}
