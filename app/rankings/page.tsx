import { CalendarRange, Crown, Layers, Trophy, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LottiePlayer } from "@/components/lottie-player";
import { RankingBars } from "@/components/records/RankingBars";
import { RankingList } from "@/components/records/RankingList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { periodLabel } from "@/lib/academic-semester";
import { requireRole } from "@/lib/auth/session";
import { batchPeriod } from "@/lib/batch";
import { periodKey, pickDefault, semesterChoices } from "@/lib/dashboard";
import { todayIso } from "@/lib/dates";
import { GRADE_MAX, GRADE_TYPES } from "@/lib/grading-shared";
import { rankingBatches, rankings } from "@/lib/rankings";
import { cn } from "@/lib/utils";
import { SemesterSelect } from "../_dashboard/SemesterSelect";
import { SubjectMultiSelect } from "../SubjectMultiSelect";

type SearchParams = { semester?: string; view?: string; batch?: string | string[] };

const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
const one = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const panel = "rounded-[1.75rem] border border-border/70 bg-card";

export default function Page({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={<RankingsSkeleton />}>
      <Rankings searchParams={searchParams} />
    </Suspense>
  );
}

// Admin only. Two views: "By semester" (default; ?semester=<id> = that semester's grades only, default the current or latest semester, ?semester=all = every semester) and
// "By batch" (?view=batch&batch=<id>&batch=<id>…: the chosen batches, each student with every grade they have).
async function Rankings({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireRole("admin");
  const [sp, choices, batchOptions] = await Promise.all([searchParams, semesterChoices(), rankingBatches()]);
  const byBatch = sp.view === "batch";
  // ?semester=all = every semester; no or unknown id = the semester running today, else the latest started (pickDefault)
  const selected = byBatch || sp.semester === "all" ? null : (choices.find((c) => String(c.id) === sp.semester) ?? pickDefault(choices));
  const picked = byBatch ? [...new Set([sp.batch ?? []].flat().map(Number))].filter((id) => batchOptions.some((b) => b.id === id)) : [];
  const waiting = byBatch && picked.length === 0; // "By batch" before any batch is picked
  const { batches, best, students } = waiting
    ? { batches: [], best: null, students: 0 }
    : await rankings(byBatch ? { batchIds: picked } : { semesterId: selected?.id ?? null });
  const nowKey = periodKey(batchPeriod(todayIso()));
  const period = selected ? periodLabel(selected) : "All semesters";
  // one semester opens that semester's record; otherwise the scores span semesters, so the all-semesters record
  const record = (id: number) => `/student-records/${id}/${selected?.id ?? "all"}`;
  const scope = selected ? `${period} grades only` : "Every grade, all semesters";
  const top = best?.overall[0];
  const tab = "rounded-full px-4 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40";

  const stats: { label: string; value: string; icon: LucideIcon; tint: string }[] = [
    { label: "Students ranked", value: students.toLocaleString("en-US"), icon: Users, tint: "bg-primary/10 text-primary" },
    { label: "Batches", value: batches.length.toLocaleString("en-US"), icon: Layers, tint: "bg-amber-500/12 text-amber-700" },
    { label: "Best average", value: top ? `${one(top.score)} / 100` : "–", icon: Crown, tint: "bg-success/12 text-success" },
  ];

  return (
    <main className="flex flex-col gap-8">
      <section aria-labelledby="rankings" className={panel}>
        <div className="grid items-center gap-6 px-6 pt-8 pb-6 sm:px-10 md:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <h1 id="rankings" className="font-heading text-2xl font-bold sm:text-3xl">Rankings</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Students ranked by their final grades, batch by batch: the average of their subject totals (out of 100).
              By semester counts that semester&apos;s grades only; by batch counts every grade of the batches you pick, whatever
              the semester. Inactive students are left out. Select a student to open their record.
            </p>
            <nav aria-label="Ranking view" className="mt-6 inline-flex gap-1 rounded-full bg-muted p-1">
              <Link href="/rankings" aria-current={byBatch ? undefined : "page"} className={cn(tab, byBatch ? "text-muted-foreground hover:text-foreground" : "bg-card shadow-sm")}>By semester</Link>
              <Link href="/rankings?view=batch" aria-current={byBatch ? "page" : undefined} className={cn(tab, byBatch ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}>By batch</Link>
            </nav>
            {byBatch ? (
              // a GET form: the picked batches go in the address as batch=<id>, so a comparison can be bookmarked
              <form action="/rankings" key={picked.join(",")} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <input type="hidden" name="view" value="batch" />
                <div className="min-w-0 flex-1 sm:max-w-lg">
                  <SubjectMultiSelect name="batch" label="Batches to rank" options={batchOptions} defaultValue={picked} placeholder="Type to search batches…" />
                </div>
                <Button type="submit" size="lg">Show rankings</Button>
              </form>
            ) : (
              <div className="mt-4">
                <SemesterSelect
                  basePath="/rankings"
                  value={selected?.id ?? "all"}
                  choices={[
                    { id: "all", label: "All semesters", current: false },
                    ...choices.map((c) => ({ id: c.id, label: periodLabel(c), current: periodKey(c) === nowKey })),
                  ]}
                />
              </div>
            )}
          </div>
          <LottiePlayer name="data-analysis" className="hidden size-64 md:block lg:size-72" />
        </div>
        <dl className="grid overflow-hidden rounded-b-[1.75rem] border-t border-border/70 sm:grid-cols-3">
          {stats.map((s, i) => (
            <div key={s.label} className={cn("flex flex-col gap-3 border-border/70 px-6 py-6 sm:px-8", i < 2 && "border-b sm:border-r sm:border-b-0")}>
              <dt className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className={cn("grid size-8 place-items-center rounded-lg", s.tint)}><s.icon className="size-4" aria-hidden="true" /></span>
                {s.label}
              </dt>
              <dd className="font-heading text-3xl font-bold tabular-nums sm:text-4xl">{s.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {waiting ? (
        <section aria-labelledby="pick-batches" className={cn(panel, "flex flex-col items-center px-6 py-10 text-center")}>
          <LottiePlayer name="calendar-booking" className="aspect-[16/9] w-64" />
          <h2 id="pick-batches" className="mt-2 font-heading text-2xl font-bold">Pick the batches to rank</h2>
          <p className="mt-2 max-w-md text-muted-foreground">
            Add one or more batches above and select Show rankings. Each student is scored with every final grade they have, across all semesters.
          </p>
        </section>
      ) : students === 0 || !best ? (
        <section aria-labelledby="no-rankings" className={cn(panel, "flex flex-col items-center px-6 py-10 text-center")}>
          <LottiePlayer name="get-things-done" className="aspect-[1100/1000] w-56" />
          <h2 id="no-rankings" className="mt-2 font-heading text-2xl font-bold">No rankings yet</h2>
          <p className="mt-2 max-w-md text-muted-foreground">
            {byBatch ? `No student of ${picked.length === 1 ? "this batch" : "these batches"} has a final grade yet.`
              : selected ? `No student has a final grade in ${period} yet.` : "No student has a final grade yet."} Rankings show up as
            teachers grade their students{selected ? "; try All semesters or another semester." : "."}
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/academic-semesters"><CalendarRange aria-hidden="true" />Go to Semesters</Link>
          </Button>
        </section>
      ) : (
        <>
          {batches.map((b) => (
            <section key={b.id ?? "none"} aria-labelledby={`batch-${b.id ?? "none"}`} className={cn(panel, "p-6 sm:p-8")}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <LottiePlayer name="employee-content" className="-my-3 -ml-2 size-16 shrink-0" />
                  <div>
                    <h2 id={`batch-${b.id ?? "none"}`} className="font-heading text-xl font-bold">{b.label}</h2>
                    <p className="text-sm text-muted-foreground">{scope}</p>
                  </div>
                </div>
                <ul className="flex flex-wrap gap-2 text-xs font-medium">
                  <li className="rounded-full bg-muted px-3 py-1">{plural(b.students.length, "student")} ranked</li>
                  <li className="rounded-full bg-primary/12 px-3 py-1 text-primary">
                    Average {one(Math.trunc((b.students.reduce((n, s) => n + s.score, 0) / b.students.length) * 100) / 100)} / 100
                  </li>
                </ul>
              </div>
              <RankingList
                rows={b.students.map((s) => ({
                  id: s.id, name: s.name, place: s.place, photo: s.hasPhoto ? `/students/${s.id}/photo` : null, href: record(s.id),
                  detail: (
                    <>
                      {plural(s.subjects, "subject")} graded · {plural(s.semesters, "semester")}
                      <span className="max-lg:hidden">
                        {" · "}{GRADE_TYPES.map((t) => `${t.short} ${s.types[t.key] === null ? "–" : one(s.types[t.key]!)}`).join(" · ")}
                      </span>
                    </>
                  ),
                  value: (
                    <>
                      <span className="font-heading text-xl font-bold tabular-nums">{one(s.score)}</span>
                      <span className="hidden text-sm text-muted-foreground sm:inline"> / 100</span>
                    </>
                  ),
                }))}
              />
            </section>
          ))}

          <section aria-labelledby="best" className={cn(panel, "p-6 sm:p-8")}>
            <div className="mb-6 flex items-center gap-3">
              <LottiePlayer name="business-plan" className="-my-4 -ml-2 size-20 shrink-0" />
              <div>
                <h2 id="best" className="font-heading text-xl font-bold">Best students</h2>
                <p className="text-sm text-muted-foreground">{scope}, every batch together: the top 5 overall and in each final grade.</p>
              </div>
            </div>
            <div className="flex flex-col gap-6">
              <div className="rounded-2xl bg-sidebar/[0.04] p-5">
                <h3 className="mb-3 flex items-center gap-2 font-heading text-lg font-bold"><Trophy className="size-5 text-primary" aria-hidden="true" />Overall</h3>
                <p className="mb-4 text-sm text-muted-foreground">Average total per subject, out of 100.</p>
                <RankingBars rows={best.overall} max={100} href={record} label="Best overall" />
              </div>
              <div className="grid gap-6 md:grid-cols-2">
                {GRADE_TYPES.map((t) => (
                  <div key={t.key} className="rounded-2xl border border-border/70 p-5">
                    <h3 className="font-heading text-base font-bold">{t.label}</h3>
                    <p className="mb-3 text-xs text-muted-foreground">Average final grade, out of {GRADE_MAX}.</p>
                    <RankingBars rows={best[t.key]} max={GRADE_MAX} href={record} label={`Best in ${t.label}`} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function RankingsSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true">
      <span role="status" className="sr-only">Loading</span>
      <Skeleton className="h-80 rounded-[1.75rem]" />
      <Skeleton className="h-96 rounded-[1.75rem]" />
      <Skeleton className="h-64 rounded-[1.75rem]" />
    </div>
  );
}
