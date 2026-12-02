import { Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/BackLink";
import { ConfirmDeleteButton } from "@/app/ConfirmDeleteButton";
import { EditLink } from "@/app/EditLink";
import { EmptyAnimation } from "@/components/empty-animation";
import { PageHeader } from "@/components/page-header";
import { HeaderSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { periodLabel } from "@/lib/academic-semester";
import { assignmentStudents, assignmentSubject } from "@/lib/assignment";
import { formatDate } from "@/lib/dates";
import { listExams } from "@/lib/exam";
import { EXAM_KINDS, examKindLabel, examName } from "@/lib/exam-shared";
import { requireTeacher, teaches } from "@/lib/grading";
import { cn } from "@/lib/utils";
import { deleteExamAction } from "../../actions";

type Params = { semesterId: string; subjectId: string };

export default function Page({ params }: { params: Promise<Params> }) {
  return (
    <Suspense fallback={<main className="flex flex-col gap-6" aria-busy="true"><span role="status" className="sr-only">Loading</span><HeaderSkeleton /><Skeleton className="h-48 rounded-xl" /></main>}>
      <Exams params={params} />
    </Suspense>
  );
}

// params and the session are request-time data, so they sit under Suspense (cacheComponents).
async function Exams({ params }: { params: Promise<Params> }) {
  const [{ teacherId }, p] = await Promise.all([requireTeacher(), params]);
  const semesterId = Number(p.semesterId), subjectId = Number(p.subjectId);
  if (!Number.isInteger(semesterId) || !Number.isInteger(subjectId) || !(await teaches(semesterId, subjectId, teacherId))) notFound();
  const [head, exams, { students, batches }] = await Promise.all([
    assignmentSubject(semesterId, subjectId), listExams(semesterId, subjectId), assignmentStudents(semesterId, subjectId),
  ]);
  if (!head) notFound();
  const base = `/teacher/gradings/exams/${semesterId}/${subjectId}`;
  const full = exams.length >= EXAM_KINDS.length;

  return (
    <main>
      <PageHeader
        title={head.subject}
        description={`${periodLabel(head.period)} midterm & final exam`}
        action={
          <div className="flex items-center gap-3">
            <BackLink href={`/teacher/gradings/exams?semester=${semesterId}`} label="Back to exams" />
            {!full && (
              <Button asChild size="lg">
                <Link href={`${base}/new`}><Plus aria-hidden="true" />Register exam</Link>
              </Button>
            )}
          </div>
        }
      />

      <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
        {full ? "Both exams are registered for this semester." : `${exams.length} of 2 exams registered. Each semester has one midterm and one final exam.`}
      </p>
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Exam</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Students scored</TableHead>
              <TableHead>Average score</TableHead>
              <TableHead className="w-24 pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {exams.map((e) => {
              const name = examName(head.subject, e.kind, head.period);
              return (
                <TableRow key={e.id}>
                  <TableCell className="pl-4 font-medium">{name}</TableCell>
                  <TableCell>
                    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", e.kind === "midterm" ? "bg-primary/10 text-primary" : "bg-sidebar text-white")}>
                      {examKindLabel(e.kind)}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(e.heldOn)}</TableCell>
                  <TableCell className="tabular-nums">
                    {e.graded} <span className="text-muted-foreground">of {students.length}</span>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {e.avg === null ? (
                      <span className="text-muted-foreground">Not scored yet</span>
                    ) : (
                      <>
                        <span className="font-medium">{e.avg}</span>
                        <span className="text-muted-foreground"> / {e.maxScore} ({Math.round((e.avg / e.maxScore) * 100)}%)</span>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="pr-4">
                    <div className="flex justify-end gap-1">
                      <EditLink href={`${base}/${e.id}/edit`} label={`Edit ${name}`} />
                      <ConfirmDeleteButton
                        action={deleteExamAction.bind(null, semesterId, subjectId, e.id)}
                        name={name}
                        noun="exam"
                        note="Its students' scores and comments are removed too."
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {exams.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  <EmptyAnimation />
                  {batches ? "No exams registered for this subject yet." : "No exams yet. This subject has no batch: an admin assigns batches on the academic semester."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </main>
  );
}
