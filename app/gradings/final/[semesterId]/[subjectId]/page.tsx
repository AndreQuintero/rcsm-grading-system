import { Layers } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/app/BackLink";
import { EmptyAnimation } from "@/components/empty-animation";
import { PageHeader } from "@/components/page-header";
import { GradeAverages } from "@/components/records/GradeAverages";
import { FormSkeleton, HeaderSkeleton } from "@/components/skeletons";
import { periodLabel } from "@/lib/academic-semester";
import { subjectInSemester } from "@/lib/academic-semester";
import { subjectTeachers } from "@/lib/admin-grading";
import { requireRole } from "@/lib/auth/session";
import { subjectGrading } from "@/lib/grading";
import { FinalGradesForm } from "./FinalGradesForm";

type Params = { semesterId: string; subjectId: string };
const panel = "rounded-[1.75rem] border border-border/70 bg-card p-6 sm:p-8";

export default function Page({ params }: { params: Promise<Params> }) {
  return (
    <Suspense fallback={<main><HeaderSkeleton /><FormSkeleton fields={["Students"]} /></main>}>
      <Subject params={params} />
    </Suspense>
  );
}

// params and the session are request-time data, so they sit under Suspense (cacheComponents).
async function Subject({ params }: { params: Promise<Params> }) {
  const [, p] = await Promise.all([requireRole("admin"), params]);
  const semesterId = Number(p.semesterId), subjectId = Number(p.subjectId);
  if (!Number.isInteger(semesterId) || !Number.isInteger(subjectId) || !(await subjectInSemester(semesterId, subjectId))) notFound();
  const [g, teachers] = await Promise.all([subjectGrading(semesterId, subjectId), subjectTeachers(semesterId, subjectId)]);
  if (!g) notFound();
  const back = `/gradings/final?semester=${semesterId}`;
  const bound = g.batches.filter((b) => b.bound);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title={`${g.subject} final gradings`}
        description={`${periodLabel(g.period)} · ${teachers.join(", ")}`}
        action={<BackLink href={back} label="Back to final gradings" />}
      />

      <section aria-labelledby="batches" className={panel}>
        <h2 id="batches" className="font-heading text-xl font-bold">Batches</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">The batches assigned to this subject. Their active students are graded below.</p>
        {bound.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {bound.map((b) => (
              <li key={b.id} className="flex items-center gap-2 rounded-full bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground">
                <Layers className="size-4" aria-hidden="true" />
                {b.label}
                <span className="text-accent-foreground/70">({b.students})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No batch assigned yet. Assign one on the academic semester (Assign batches).</p>
        )}
      </section>

      {bound.length > 0 && <GradeAverages grades={g.students.map((s) => s.grades)} title="Class averages" unit="student" />}

      {g.students.length === 0 ? (
        <section className={`${panel} py-10 text-center text-muted-foreground`}>
          <EmptyAnimation />
          {bound.length > 0 ? "The assigned batches have no active students." : "Its students show up here once a batch is assigned."}
        </section>
      ) : (
        <FinalGradesForm
          semesterId={semesterId}
          subjectId={subjectId}
          back={back}
          students={g.students.map((s) => ({ id: s.id, name: s.name, hasPhoto: s.hasPhoto, batch: s.batch, grades: s.grades, averages: s.averages }))}
        />
      )}
    </main>
  );
}
