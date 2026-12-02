import { CalendarCheck, ChevronRight, ClipboardList, FileText, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { attendanceLabel, meetingSummary, type Marks } from "@/lib/class-work-shared";
import type { ExamRow } from "@/lib/exam";
import { examKindLabel } from "@/lib/exam-shared";
import { cn } from "@/lib/utils";

const one = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const ATTENDANCE_TONE: Record<string, string> = {
  present: "bg-success/12 text-success",
  late: "bg-amber-500/12 text-amber-800",
  absent: "bg-destructive/10 text-destructive",
  excused: "bg-primary/10 text-primary",
};

// A student's attendance status as a coloured pill, or a dash when not given.
export function AttendanceBadge({ value }: { value: Marks["attendance"] }) {
  if (!value) return <span className="text-muted-foreground">–</span>;
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", ATTENDANCE_TONE[value])}>{attendanceLabel(value)}</span>;
}

// The class average % of each exam scored so far, and their mean (exams may have different maximum points, so the
// percentages are averaged rather than the points). null when no exam has a score yet.
export function examSummary(exams: ExamRow[]) {
  const pcts = exams.filter((e) => e.avg !== null).map((e) => ({ kind: e.kind, pct: Math.round((e.avg! / e.maxScore) * 100) }));
  return { pcts, avg: pcts.length ? Math.round(pcts.reduce((a, b) => a + b.pct, 0) / pcts.length) : null };
}

// The weekly meeting's class work cards for one subject, each opening its page: attendance rate with the counts,
// the class average % earned in the meeting's assignments, the participation average out of 100, and (for the whole
// semester, not the week) the average % of the subject's midterm and final exam.
export function ClassWorkAverages({ marks, assignments, assignmentsHref, attendanceHref, participationHref, exams, examsHref }: {
  marks: Marks[]; assignments: number; assignmentsHref: string; attendanceHref: string; participationHref: string; exams: ExamRow[]; examsHref: string;
}) {
  const ex = examSummary(exams);
  const s = meetingSummary(marks);
  const c = s.attendance.counts;
  const card = "flex h-full flex-col gap-3 rounded-[1.75rem] border border-border/70 bg-card p-6";
  const linkCard = cn(card, "group outline-none transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_12px_32px_-16px_rgba(46,99,207,0.35)] focus-visible:ring-3 focus-visible:ring-ring/40");
  const chevron = <ChevronRight className="mt-2.5 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />;
  const head = (Icon: typeof CalendarCheck, tint: string, label: string) => (
    <span className="flex min-h-10 items-center gap-2.5 text-sm text-muted-foreground">
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tint)}><Icon className="size-4" aria-hidden="true" /></span>
      {label}
    </span>
  );
  const big = "font-heading text-4xl font-bold whitespace-nowrap tabular-nums";
  const small = "text-lg font-medium text-muted-foreground";
  const scored = (n: number) => `${n} student${n === 1 ? "" : "s"}`;
  return (
    <section aria-labelledby="summary">
      <h2 id="summary" className="sr-only">Class work</h2>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <li>
          <Link href={attendanceHref} className={linkCard}>
            <span className="flex items-start justify-between gap-2">{head(CalendarCheck, "bg-success/12 text-success", "Attendance")}{chevron}</span>
            <span className={big}>{s.attendance.pct === null ? "–" : `${s.attendance.pct}%`}<span className={small}> present</span></span>
            <span className="text-sm text-muted-foreground">
              {s.attendance.n ? `${c.present} present · ${c.late} late · ${c.absent} absent · ${c.excused} excused` : "No attendance yet. Open to take it."}
            </span>
          </Link>
        </li>
        <li>
          <Link href={assignmentsHref} className={linkCard}>
            <span className="flex items-start justify-between gap-2">{head(ClipboardList, "bg-primary/10 text-primary", "Assignments and Activities")}{chevron}</span>
            <span className={big}>{s.assignments.avg === null ? "–" : `${Math.round(s.assignments.avg)}%`}<span className={small}> average</span></span>
            <span className="text-sm text-muted-foreground">
              {assignments ? `${assignments} assignment${assignments === 1 ? "" : "s"} · ${scored(s.assignments.n)} scored` : "No assignments yet. Open to register one."}
            </span>
          </Link>
        </li>
        <li>
          <Link href={participationHref} className={linkCard}>
            <span className="flex items-start justify-between gap-2">{head(MessagesSquare, "bg-amber-500/12 text-amber-700", "Participation")}{chevron}</span>
            <span className={big}>{s.participation.avg === null ? "–" : one(s.participation.avg)}<span className={small}> / 100</span></span>
            <span className="text-sm text-muted-foreground">{s.participation.n ? `${scored(s.participation.n)} scored` : "No scores yet. Open to give them."}</span>
          </Link>
        </li>
        <li>
          <Link href={examsHref} className={linkCard}>
            <span className="flex items-start justify-between gap-2">{head(FileText, "bg-sidebar text-white", "Midterm & final exam")}{chevron}</span>
            <span className={big}>{ex.avg === null ? "–" : `${ex.avg}%`}<span className={small}> average</span></span>
            <span className="text-sm text-muted-foreground">
              {ex.pcts.length
                ? `${ex.pcts.map((p) => `${examKindLabel(p.kind)} ${p.pct}%`).join(" · ")} · this semester`
                : exams.length ? "Not scored yet. Open to score them." : "No exams yet this semester. Open to register them."}
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
