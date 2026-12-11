import { CheckCircle2, GraduationCap, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/app/_dashboard/Avatar";
import { SearchSelect } from "@/app/SearchSelect";
import { EmptyAnimation } from "@/components/empty-animation";
import { FilterActions } from "@/components/filter-actions";
import { GraduatedBadge } from "@/components/graduated-badge";
import { LottiePlayer } from "@/components/lottie-player";
import { Pager } from "@/components/pager";
import { StatusBadge } from "@/components/status-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { periodLabel } from "@/lib/academic-semester";
import { requireRole } from "@/lib/auth/session";
import { formatDate, ordinal } from "@/lib/dates";
import { studentRecordBatches } from "@/lib/student-records";
import { STUDENT_STATUS_PAGE_SIZE, studentStatusList, type StatusStudent } from "@/lib/student-status";
import { GRADUATION_SEMESTERS, graduationBlocker, PROGRESS, type Progress } from "@/lib/student-status-shared";
import { cn } from "@/lib/utils";
import { GraduationButton, InternshipForm, WithdrawalButton } from "./StatusControls";
import { param } from "@/lib/search-params";

type SearchParams = { name?: string; batch?: string; page?: string };

const panel = "rounded-[1.75rem] border border-border/70 bg-card";
const TONE: Record<Progress, string> = {
  completed: "bg-success/12 text-success",
  in_progress: "bg-primary/12 text-primary",
  not_completed: "bg-muted text-muted-foreground",
  withdrawal: "bg-destructive/10 text-destructive",
};

function Pill({ status }: { status: Progress }) {
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE[status])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {PROGRESS[status]}
    </span>
  );
}

export default function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<StatusSkeleton />}>
      <StudentStatus searchParams={searchParams} />
    </Suspense>
  );
}

// Admin only. Each student's semesters (start date + status), internship and graduation; filters: name, batch.
async function StudentStatus({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const name = param(sp.name).trim();
  const batch = /^(\d+|none)$/.test(sp.batch ?? "") ? sp.batch! : "";
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);
  const [{ students, total, stats }, batches] = await Promise.all([studentStatusList({ name, batch, page }), studentRecordBatches()]);
  const pages = Math.max(1, Math.ceil(total / STUDENT_STATUS_PAGE_SIZE));
  const filtered = Boolean(name || batch);
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (name) q.set("name", name);
    if (batch) q.set("batch", batch);
    if (p > 1) q.set("page", String(p));
    const qs = q.toString();
    return qs ? `/student-status?${qs}` : "/student-status";
  };

  const tiles: { label: string; value: number; icon: LucideIcon; tint: string }[] = [
    { label: filtered ? "Students found" : "Students", value: total, icon: Users, tint: "bg-primary/10 text-primary" },
    { label: `${GRADUATION_SEMESTERS}+ semesters completed`, value: stats.ready, icon: CheckCircle2, tint: "bg-success/12 text-success" },
    { label: "Graduated", value: stats.graduated, icon: GraduationCap, tint: "bg-amber-500/12 text-amber-700" },
  ];

  return (
    <main className="flex flex-col gap-8">
      <section aria-labelledby="student-status" className={panel}>
        <div className="grid items-center gap-6 px-6 pt-8 pb-6 sm:px-10 md:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <h1 id="student-status" className="font-heading text-2xl font-bold sm:text-3xl">Student status</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Each student&apos;s semesters with their start date and status, the internship and the graduation. A semester is
              completed when every subject has all 4 grades. Graduating needs {GRADUATION_SEMESTERS} completed semesters and a
              completed internship.
            </p>
            {/* keyed on the active filters so Clear (a client-side navigation) rebuilds the inputs */}
            <form key={pageHref(1)} method="get" role="search" aria-label="Filter students" className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="filter-name">Name</Label>
                  <Input id="filter-name" name="name" defaultValue={name} placeholder="First, middle or last name" />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="filter-batch">Batch</Label>
                  <SearchSelect
                    id="filter-batch"
                    name="batch"
                    defaultValue={batch}
                    options={[{ value: "", label: "Any batch" }, { value: "none", label: "No batch" }, ...batches.map((b) => ({ value: String(b.id), label: b.label }))]}
                  />
                </div>
              </div>
              <FilterActions clearHref="/student-status" filtered={filtered} />
            </form>
          </div>
          <LottiePlayer name="business-plan" className="hidden size-64 md:block lg:size-72" />
        </div>
        <dl className="grid overflow-hidden rounded-b-[1.75rem] border-t border-border/70 sm:grid-cols-3">
          {tiles.map((s, i) => (
            <div key={s.label} className={cn("flex flex-col gap-3 border-border/70 px-6 py-6 sm:px-8", i < 2 && "border-b sm:border-r sm:border-b-0")}>
              <dt className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className={cn("grid size-8 place-items-center rounded-lg", s.tint)}><s.icon className="size-4" aria-hidden="true" /></span>
                {s.label}
              </dt>
              <dd className="font-heading text-3xl font-bold tabular-nums sm:text-4xl">{s.value.toLocaleString("en-US")}</dd>
            </div>
          ))}
        </dl>
      </section>

      {students.length === 0 ? (
        <section className={cn(panel, "px-6 py-10 text-center text-muted-foreground")}>
          <EmptyAnimation />
          {total === 0 ? (filtered ? "No students match these filters." : "No students registered yet.") : "No students on this page."}
        </section>
      ) : (
        <ul className="flex flex-col gap-6" aria-label="Students">
          {students.map((s) => <StudentPanel key={s.id} s={s} />)}
        </ul>
      )}
      <Pager page={page} pages={pages} href={pageHref} />
    </main>
  );
}

function StudentPanel({ s }: { s: StatusStudent }) {
  // the semesters graduation still needs show as not taken yet; a withdrawn semester doesn't use one up
  const missing = Math.max(0, GRADUATION_SEMESTERS - s.semesters.filter((x) => !x.withdrawn).length);
  const blocker = graduationBlocker(s.completed, s.internship.status);
  const tile = "flex min-h-40 min-w-0 flex-col gap-2 rounded-2xl border border-border/70 p-4";
  return (
    <li className={cn(panel, "p-6 sm:p-8")} aria-labelledby={`student-${s.id}`}>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar src={s.hasPhoto ? `/students/${s.id}/photo` : null} className="size-14 ring-4 ring-accent" />
        <div className="min-w-0 flex-1">
          <h2 id={`student-${s.id}`} className="font-heading text-xl font-bold">
            <Link href={`/student-records/${s.id}`} className="underline-offset-4 hover:underline">{s.name}</Link>
          </h2>
          <p className="text-sm text-muted-foreground">{s.batch ?? "No batch"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!(s.status === "graduated" && s.graduatedOn) && <StatusBadge status={s.status} />}
          {s.graduatedOn && <GraduatedBadge on={s.graduatedOn} />}
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        {s.completed} of {GRADUATION_SEMESTERS} semesters completed{s.completed > GRADUATION_SEMESTERS ? ` (${s.completed} in all)` : ""}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {s.semesters.map((x, i) => (
          <section key={x.id} aria-label={`Semester ${i + 1}`} className={tile}>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{ordinal(i + 1)} semester</p>
            <p className="font-medium">{periodLabel(x)}</p>
            <p className="text-sm text-muted-foreground">Starts {formatDate(x.start)}</p>
            <p className="text-sm text-muted-foreground">{x.batch ?? "No batch"}</p>
            <Pill status={x.status} />
            <div className="mt-auto">
              <WithdrawalButton studentId={s.id} semesterId={x.id} student={s.name} period={periodLabel(x)} withdrawn={x.withdrawn} />
            </div>
          </section>
        ))}
        {Array.from({ length: missing }, (_, i) => (
          <section key={`missing-${i}`} aria-label={`Semester ${s.semesters.length + i + 1}`} className={cn(tile, "border-dashed bg-muted/30")}>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{ordinal(s.semesters.length + i + 1)} semester</p>
            <p className="font-medium text-muted-foreground">Not taken yet</p>
            <p className="text-sm text-muted-foreground">No start date</p>
            <Pill status="not_completed" />
          </section>
        ))}

        <section aria-label="Internship" className={cn(tile, "bg-accent/40")}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Internship</p>
            <Pill status={s.internship.status} />
          </div>
          {s.internship.locked ? (
            <>
              <p className="text-sm text-muted-foreground">Date: <span className="font-medium text-foreground">Not set</span></p>
              <p className="text-xs text-muted-foreground">The internship can be set after {GRADUATION_SEMESTERS} completed semesters.</p>
            </>
          ) : (
            <InternshipForm studentId={s.id} on={s.internship.on} status={s.internship.status} />
          )}
        </section>

        <section aria-label="Graduation" className={cn(tile, s.graduatedOn ? "border-amber-300 bg-amber-50" : "bg-accent/40")}>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Graduation</p>
          {s.graduatedOn ? (
            <p className="flex items-center gap-2 font-medium text-amber-800">
              <GraduationCap className="size-5" aria-hidden="true" />Graduated on {formatDate(s.graduatedOn)}
            </p>
          ) : (
            <p className="font-medium">Not graduated</p>
          )}
          {!s.graduatedOn && blocker && <p className="text-xs text-muted-foreground">{blocker}</p>}
          <div className="mt-auto">
            <GraduationButton studentId={s.id} student={s.name} graduated={Boolean(s.graduatedOn)} blocker={blocker} />
          </div>
        </section>
      </div>
    </li>
  );
}

function StatusSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <span role="status" className="sr-only">Loading</span>
      <Skeleton className="h-96 rounded-[1.75rem]" />
      <Skeleton className="h-80 rounded-[1.75rem]" />
      <Skeleton className="h-80 rounded-[1.75rem]" />
    </div>
  );
}
