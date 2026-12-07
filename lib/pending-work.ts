import { meetingPending, type MeetingPending } from "@/lib/class-work";
import { semesterDetail, type DashboardTeacher } from "@/lib/dashboard";
import { subjectGrading, teacherSubjects } from "@/lib/grading";
import { homeSummary } from "@/lib/grading-shared";

export type PendingSubject = Awaited<ReturnType<typeof teacherSubjects>>[number] & {
  meetings: MeetingPending[]; // weekly meetings of this teacher with students missing marks in this subject
  missing: ReturnType<typeof homeSummary>["missing"][number] | null; // students missing final grades, by type
  pending: number; // items: no batch (1) + meetings + missing final grades (1)
};

// Admin "Pending work": every teacher of the semester with their subjects and the same pending items as the teacher home
// (no batch, weekly meetings missing marks, students missing final grades). Final grades are shared by a subject's teachers,
// so they show under each of them. Teachers with the most pending items first, then by name.
export async function semesterPending(semesterId: number) {
  const { teachers } = await semesterDetail(semesterId);
  const work = await Promise.all(teachers.map((t) => Promise.all([teacherSubjects(semesterId, t.id), meetingPending(t.id, semesterId)])));
  const ids = [...new Set(work.flatMap(([subjects]) => subjects.map((s) => s.id)))];
  const pages = new Map(await Promise.all(ids.map(async (id) => [id, await subjectGrading(semesterId, id)] as const)));

  return teachers
    .map((t, i): Omit<DashboardTeacher, "subjects"> & { subjects: PendingSubject[]; pending: number } => {
      const [subjects, weekly] = work[i];
      const list = subjects.map((s): PendingSubject => {
        const meetings = weekly.filter((w) => w.subjectId === s.id);
        const [missing = null] = homeSummary([{ subjectId: s.id, subject: s.name, students: pages.get(s.id)?.students ?? [] }]).missing;
        return { ...s, meetings, missing, pending: (s.batches === 0 ? 1 : 0) + meetings.length + (missing ? 1 : 0) };
      });
      return { ...t, subjects: list, pending: list.reduce((n, s) => n + s.pending, 0) };
    })
    .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name));
}
