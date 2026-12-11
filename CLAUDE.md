# RCSM Grading System — project guide

Admin web app for **Revival Cry School of Ministry**: register and manage teachers, subjects, students,
batches (intakes of students), academic semesters and admins, see the sign-in accounts (Users), with an admin dashboard at `/`. Read `AGENTS.md` too: this is Next.js 16, which differs from older versions —
check `node_modules/next/dist/docs/` before using a Next API you are unsure of.

## Stack

- Next.js 16 (App Router, Turbopack) with `cacheComponents: true` and `partialPrefetching: true` (`next.config.ts`).
  Server-action body limit raised to 3 MB for photo uploads.
- React 19, TypeScript, Tailwind CSS v4, shadcn/ui (style "radix-nova", Radix primitives, `lucide-react` icons,
  `sonner` toasts). The shadcn class merger is the `cn` package (`lib/utils.ts` re-exports it).
- Postgres on Neon via `@neondatabase/serverless` (HTTP driver, tagged-template `sql` in `lib/db.ts`).
  **The sandbox and production share the same database.**
- Env vars (see `.env.example`): `DATABASE_URL`, `APP_BASE_URL` (setup links are built from it, never from the request),
  `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY` (template params: email, link, name, subject).
- Hosted on Vercel (team `andre-quintero-projects`, project `rcsm-grading-system`).

## Layout

```
app/
  page.tsx              admin dashboard (`/`): hero (student count + status bar, Lottie), stat row (teachers, subjects, admins,
                        active users), semester picker (?semester=id; default = running today, else latest started, else nearest
                        future — `pickDefault` in lib/dashboard.ts, 1st semester Jan–May precedes 2nd Jun–Dec), teachers (bottom
                        Sheet drawer with that semester's subjects), one panel per batch (non-inactive students, each linking to
                        /student-records/<id>/<semester>), then "Top students" last (top 5 + ties by average total per subject,
                        dense places 1st/1st/2nd, inactive left out; semesterRanking + rankStudents in lib/dashboard.ts), empty state;
                        client bits in app/_dashboard/ (SemesterSelect = dark pill + own listbox with a search box: every typed word must
                        appear in the label, matchChoices; arrows/Enter/Escape, click outside closes; TeacherList, Avatar)
  not-found.tsx         branded 404 (unknown URLs + every notFound()): empty-state card with the page-not-found Lottie, "Go to home" → / (the proxy
                        sends teachers/students to their own home); signed-out visitors get /login first, and a non-admin outside their
                        area gets the proxy's plain 403
  layout.tsx            root shell: NavigationProgress, SiteHeader sidebar + content, TooltipProvider, Toaster (light, top-right),
                        EnableBiometricsPrompt (one-time "Sign in faster next time?" offer after a password sign-in)
  biometrics.ts         browser side of biometric sign-in: biometricsAvailable (platform authenticator check), enrollThisDevice
  NavigationProgress    top loading bar (flame-blue gradient, glow, shimmer; shown after 120 ms, trickles to <90%). Starts on
                        same-site link clicks (capture phase: <Link> preventDefaults), GET form submits, forms with
                        `data-navigates` (switch role, sign out) and startNavigationProgress() (router.push/replace callers);
                        ends when the address changed AND no `data-slot="skeleton"` is left (PPR shows the shell at once); 10 s cap
  SiteHeader.tsx        charcoal sidebar nav (Teachers, Subjects, Students, Student records, Student status, Rankings, Pending work, Gradings, Batches, Semesters, Admins, Users); active link via usePathname in Suspense;
                        below md a top bar with a burger: MobileMenu (components/ui/sheet, slides in from the right) shows the
                        same SessionNav pieces (account card, links, switch role, sign out) and closes on navigation;
                        the session menu is hidden on the public sign-in pages (HideOnPublicPages, PUBLIC_PATHS in lib/auth/roles.ts,
                        shared with the proxy) because the root layout stays mounted when an expired session redirects to /login
  ConfirmDeleteButton   trash icon + AlertDialog; takes a bound server action (+ optional note); an action returning { error } shows it as an error toast
  EditLink              pencil icon link with tooltip
  SearchSelect          single-choice select you can type into: `name` → hidden input (Student records batch filter),
                        `onPick` → an action that resets (semester form "Add a teacher…")
  SubjectMultiSelect    searchable multi-select (search icon + hint kept after picks, chips, keyboard) posting hidden inputs (semester form: one per teacher)
  <feature>/page.tsx            list page: PageHeader, filter Card (GET form), Table, Pager
  <feature>/new/page.tsx        register page;   <feature>/new/<Feature>Form.tsx  client form (create + edit)
  <feature>/new/actions.ts      create server action;  <feature>/actions.ts  update + delete actions
  <feature>/[id]/edit/page.tsx  edit page (reuses the form)
  <students|teachers|admins|users>/[id]/photo/route.ts  serve the optional photo bytes (stored in Postgres, admin only) via lib/photo-response.ts
  login/, set-password/, forgot-password/  public pages (two-step login + BiometricButton when this browser is enrolled;
                        password form for both link kinds; reset request);
  account/               any signed-in user's own page (menu avatar/name links here): username + avatar edit, email
                        read-only, member since, role tags, change password (current + new, same rules/checklist), Biometric sign-in (Passkeys:
                        devices with Remove, "Turn on for this device" from a password session); actions.ts also
                        switchRole + logout; photo/route.ts the user's avatar (?v= cache-buster from users.updated_at)
  academic-semesters/    list (year filter; amber warning icon + tooltip linking to the batches screen when a subject has no batch,
                        `unassigned` in listAcademicSemesters) + register/edit (AcademicSemesterForm: year + semester radios, batch cards,
                        teacher rows each with a SubjectMultiSelect posted as subjects-<teacherId>; edit footer has "Assign batches to
                        subjects") + delete; [id]/batches = "Assign batches" (student-records style: hero with counts + Calendar booking
                        Lottie, one card per subject with its teachers and SubjectBatchBinder (bound batches as removable chips + a SubjectMultiSelect over the free ones: "Add batches" binds every picked batch in one click, assignBatchAction takes a list); no subjects → get-things-done empty state
                        linking back to the edit form; semesterSubjectBatches, actions require admin + subjectInSemester)
  student-records/      admin "Student records": all students (name/email/batch incl. "No batch"/status filters, 10 per page);
                        [studentId] = hero (Calendar booking Lottie) + semester cards (graded count, total average, % of points)
                        plus a first "All semesters" card, or a no-semesters state; [studentId]/[semesterId] = record
                        (semesterId "all" = every semester combined: cards tagged with their semester, bars averaged across
                        semesters, picker option "All semesters") (dashboard-style semester row: Calendar booking Lottie, period,
                        graded count, and the SemesterSelect pill with pathTemplate over the student's semesters, always shown; StudentHero, GradeAverages, one card per subject with grades + its teachers +
                        comment, ScoreBars + ScoreGauge, no-grades state)
  student-status/       admin "Student status" (menu item after Student records): rankings-style hero (business-plan Lottie, stats:
                        students, 4+ semesters completed, graduated) with name + batch (SearchSelect, "No batch") GET filters; one panel per
                        student (10 per page): a tile per semester in time order (period, "Starts January 1st / June 1st", status pill,
                        "Mark withdrawal"/"Remove withdrawal" with AlertDialog), padded to 4 with "Not taken yet" tiles, an Internship
                        tile (below 4 completed semesters: "Date: Not set" and a note, no inputs; then date + status select + Save) and a Graduation tile ("Mark as graduated",
                        disabled with the reason until allowed; "Undo graduation"). StatusControls.tsx = client buttons/forms; actions.ts
                        (requireRole admin) → lib/student-status.ts (studentStatusList, setWithdrawal, setInternship, setGraduated)
  rankings/             admin "Rankings" (menu item after Student records). Two views (pill tabs): "By semester" (default;
                        SemesterSelect with "All semesters" (?semester=all) + each semester, ?semester=<id> = **that semester's grades only**, not
                        cumulative; default = the current or latest started semester, pickDefault) and "By batch" (?view=batch&batch=<id>…: GET form with SubjectMultiSelect over every batch, any number;
                        the picked batches with **every grade they have, whatever the semester**; none picked → "Pick the batches to rank"
                        state, calendar-booking Lottie). Hero (data-analysis Lottie) + 3 stats; one panel per batch (newest first, "No batch"
                        last) with a RankingList (dense places), then "Best students" charts (RankingBars: place, avatar, name + batch, bar;
                        top 5 + "n more tied" overall /100 and per grade type /25, every batch shown together). Score = average of the
                        student's subject totals (as the dashboard Top students), inactive left out; rows link to the record of the
                        semester shown, else /student-records/<id>/all; no grades → get-things-done empty state (lib/rankings.ts:
                        `rankings({ semesterId } | { batchIds })`, `rankingBatches`)
  pending-work/         admin "Pending work" (menu item after Rankings): SemesterSelect (?semester=, default pickDefault) + hero
                        (get-things-done Lottie, stats: teachers, subjects, pending items, all caught up); one panel per teacher of the
                        semester (avatar, name, email, age, subject count, "n pending items" / "All caught up"; most pending first, then
                        name) with a card per subject (fully graded bar + the teacher-home items: no batch → link to Assign batches, the
                        teacher's weekly meetings missing marks, students missing final grades by type); no semester / no teachers →
                        calendar-booking empty state (lib/pending-work.ts `semesterPending`: semesterDetail + teacherSubjects +
                        meetingPending + subjectGrading/homeSummary; final grades are shared, so they show under each teacher of the subject)
  gradings/             admin "Gradings" (menu item after Pending work): admins type in grades teachers hand in on paper. page.tsx =
                        chooser ("Final gradings" / "Weekly grades"); final/ and class-work/ = SemesterSelect + one panel per teacher of
                        the semester with their subject cards (SemesterTeachers.tsx). final/[semesterId]/[subjectId] = batches, GradeAverages,
                        FinalGradesForm: one row per graded student, 4 grades 0–25 (blank = follow the average, hint "avg X") + Total / 100
                        (computed; typing only the total splits it equally, leftover cents to the first grades: splitTotal in grading-shared);
                        saves only changed rows via saveGrades(…, keepComment = true). class-work/[sem]/[teacher]/[subject] = the teacher's
                        weeks of the subject (teacherMeetings; a week with pending marks (meetingPending) gets an amber warning icon + "Pending grades: …") + "Register a new week" (insertMeeting under that teacher); [meetingId] = WeekForm:
                        attendance radios, "Assignments & activities" score and participation 0–100 per student. The admin never registers an
                        assignment: the first score creates a generic one for the week ("Assignments and activities", 100 points, dated on the
                        meeting, marked `assignments.generic` (migration 029; unique per meeting + subject, so concurrent first saves make one; found by the flag, never by name, so a teacher's same-name assignment is left alone); genericAssignment/saveGenericScores in lib/admin-grading.ts), later saves reuse it. Actions in gradings/actions.ts
                        (requireRole admin + subjectInSemester / teaches + own meeting)
  users/                 admin view of sign-in accounts (users table): list (username/email/status filters; status = USER_STATUS_SQL, isUserStatus) + [id] details; no register/
                        edit/delete — only Inactivate/Reactivate (ActiveToggle, AlertDialog + toast; not for your own account) and, when the user
                        has passkeys, "Remove biometric devices" (ClearPasskeysButton → clearUserPasskeys; details row "Biometric sign-in")
  teacher/gradings/     teacher area (menu: Home, Gradings, Assignments, Score records): page.tsx = chooser with three cards, "Final gradings"
                        (final/: semester picker (?semester=, same default rule as the dashboard, over the teacher's own semesters) + subject
                        cards) and "Class work" (class-work/: the teacher's weekly meetings — list with semester picker (same default rule), 10 per
                        page newest first, View/Edit/Delete; new/ + [meetingId]/edit = MeetingForm (name, date; semester fixed from the
                        list); [meetingId]?subject= = summary: subject pill (SemesterSelect kind="subject") over the teacher's subjects that
                        semester, ClassWorkAverages = 4 cards (Attendance % present + counts, links to [meetingId]/attendance?subject=; Assignments and Activities = class average % earned
                        in the meeting's assignments of the subject, links to /teacher/assignments/<sem>/<subject>?meeting=<id>; Participation
                        participation avg / 100, links to [meetingId]/participation?subject=; 4th card "Midterm & final exam" = for the whole semester, not the week:
                        mean of each exam's class average % (examSummary; exams can have different maximums), "Midterm 70% · Final 90%",
                        links to exams/<sem>/<subject>), student list (graded students of the subject) linking to [meetingId]/students/[studentId]?subject=
                        (read-only: student card with the 3 marks, then "Assignments and Activities" = the meeting's assignments of the subject
                        with score and comment + link to them, "Participation" = score + comment + link to edit, and "Midterm & final exam" = the semester's
                        exams with the student's score (% of max), comment and their mean % (studentExams), link to the exam table; empty → "No comment."); [meetingId]/attendance?subject= = AttendanceForm: one row per graded student with 4 native
                        radios (Present/Late/Absent/Excused, controlled, posted as att-<id>), live counts, "Mark everyone present" (fills the
                        form only), one "Save attendance" → toast + back to the meeting (saveAttendanceAction: own meeting + teaches);
                        [meetingId]/participation?subject= = ParticipationForm: per student a 0–100 score (part-<id>) + optional comment ≤ 2000
                        (note-<id>), live class average, "Save participation" (saveParticipationAction, same checks); the student summary
                        shows the comment); exams/ = "Midterm & final exam": semester picker + subject cards ("n of 2", examCounts)
                        like Assignments; [semesterId]/[subjectId] = table (name, Midterm/Final pill, date, "n of N" scored, "avg / max (pct%)",
                        edit + delete; "Register exam" hidden once both exist); new/ + [examId]/edit = ExamForm: read-only name built live
                        (examName: "<Subject> Midterm|Final exam - <year> - 1st|2nd Semester", never stored), Midterm/Final native radios (a kind
                        already registered shows examTakenMessage + link to edit it and disables the button; the server refuses it too),
                        date, maximum points 1–1000, live class average, per student optional score 0..max + comment ≤ 2000; the free kind
                        is pre-picked; both taken → empty state with edit links. Actions in exams/actions.ts (requireTeacher + teaches);
                        [semesterId]/[subjectId] shows the batches an admin
                        assigned (read-only chips; teachers can't bind batches) and, once a batch is assigned, shows 5 class averages
                        (gradeAverages: per type over students who have it, total over students with ≥ 1 grade) above the students; .../[studentId] = student card + GradeForm
                        (4 inputs 0–25, 2 decimals, prefilled with the final grade; blank = use the average; a value ≠ its semester
                        average shows an amber "This final grade is different from the average for the semester: X / 25" + "Use the
                        average"; the student list marks such a grade with an amber *; live total, comment; a save toasts and returns to the subject's students via useSavedRedirect). Every page/action: requireTeacher() + teaches(semester, subject)
  teacher/assignments/  "Assignments": same first screen as Gradings (semester picker + subject cards with assignment counts);
                        [semesterId]/[subjectId] = list (weekly meeting (SearchSelect, ?meeting=; from a meeting the back link returns to it
                        and Register pre-picks it) + name + date (SearchSelect over the dates that have assignments, first option "Any date"; no native date field because Safari pre-fills it; the meeting filter likewise starts with "All weekly meetings") filters, 10 per page, newest date first; Weekly meeting column; students scored
                        "n of N", average "avg / max (pct%)", edit + delete with AlertDialog; no ranking: the
                        "Assignment ranking" was removed on request); new/ = register (no batch bound →
                        empty state saying an admin assigns batches, back to the list; no own weekly meeting in the semester → "Register a
                        weekly meeting first" (Calendar booking Lottie) linking to Class work) with AssignmentForm (weekly meeting = SearchSelect
                        over the teacher's own meetings when opened from the Assignments menu; shown fixed (fixedMeeting + note) when opened
                        with ?meeting= (from a weekly meeting) or, on edit, when it is another teacher's meeting; name, date, maximum points
                        1–1000, live class average, one row per graded student: avatar, name, batch, optional whole score
                        0..max + optional comment ≤ 2000 (comment-<id>)); [assignmentId]/edit reuses it. Actions: requireTeacher() + teaches(semester, subject)
  teacher/records/      "Score records": the teacher's students across all semesters (name/batch/semester filters, 10 per page,
                        inactive included; empty state links to Gradings); [studentId] = record: hero (Data Analysis Lottie),
                        GradeAverages, grades per semester+subject, ScoreBars (avg total per subject, CSS tooltip + sr-only
                        table) and ScoreGauge (points earned / possible for the grades given) from components/records/
  teacher/students/[id]/photo  student photo for a teacher the student is "assigned" to (same rule as score records)
  teacher/page.tsx      teacher home: welcome + semester (picker over their semesters, always shown, default rule as the dashboard), stat row
                        (subjects, batches added, students, % fully graded), grading progress per subject, pending work
                        (4 per page, ?pending=, Pager: subjects with no batch, then the teacher's own weekly meetings per subject with students
                        missing attendance, participation or a score in one of that week's assignments — a week without assignments only
                        counts attendance/participation (meetingPending in lib/class-work.ts) — then students missing final grades by type), class performance (ScoreBars) and up to 4 lowest
                        scores so far at ≤ 90% (ATTENTION_MAX_PCT) of points given (homeSummary) linking to records; no semester → empty state
  student/              student area (menu: Home, My records). Home is a placeholder; records/ = "My records": the signed-in
                        student's own SemesterCards and records/[semesterId|all] SemesterRecord (student id from the session via
                        requireStudent(), never from the URL; teachers' comments and emails shown); photo/route.ts = own student
                        photo; teachers/[id]/photo = a teacher of a subject that grades the student. SessionNav (server) + NavLinks
                        (client, menu per role) = sidebar
proxy.ts                deny-by-default gate: valid DB session + role of the area on every request (Next 16 "middleware")
components/   records/ (GradeAverages = 5-indicator row, RankingList = ranked rows (pill, avatar, name, detail, value; dashboard
              Top students), ScoreBars, ScoreGauge, StudentHero, SemesterCards, SemesterRecord,
              ExportPdfButton = "Export PDF": window.print() of the record with the file name as document.title;
              shared by the teacher, admin and student record pages; SemesterRecord/SemesterCards take a base path,
              photo routes and `self` wording), lottie-player (LottiePlayer by name; lottie-web light player, no eval for the CSP; each JSON in components/lottie/ is
              its own chunk), empty-animation ("nothing found" above every empty table message), ridge (logo mountain shape), photo-picker (optional photo on student/teacher/admin forms), page-header, pager, filter-actions, form-card, form-message (FieldError), status-badge, skeletons (list/form/header loading placeholders),
              generic-avatar, use-saved-redirect (toast + router.push to the list after a save), ui/ (shadcn; sheet = side panels, right for the mobile menu and bottom for the dashboard drawer, sliding their full size;
              select = the dashboard semester picker)
lib/auth/     roles (client-safe), sync, session, login (completeLogin: shared end of password + passkey sign-in), passkey
              (WebAuthn via @simplewebauthn/server), password (Argon2id), password-rules, tokens, rate-limit, email (EmailJS), audit,
              first-sign-in, account (own profile + change password; account-shared = client-safe types)
lib/          exam.ts (server: examCounts, listExams, getExam, studentExams, examTaken, saveExam, examScoresAbove, deleteExam; students via
              assignmentStudents), exam-shared.ts (client-safe: EXAM_KINDS, parseExam, examName, examTakenMessage),
              class-work.ts (server: listMeetings, getMeeting, insert/update/deleteMeeting, meetingStudents, meetingAssignmentCount,
              saveAttendance, saveParticipation, meetingPending), class-work-shared.ts (client-safe: ATTENDANCE, parseMeeting, parseAttendance,
              parseParticipation, meetingSummary), assignment.ts (server: assignmentSubject, assignmentCounts, listAssignments, assignmentStudents, getAssignment,
              saveAssignment, scoresAbove, deleteAssignment), assignment-shared.ts (client-safe: parseAssignment, scoreAverage),
              student-records.ts (listStudentRecords, studentRecordBatches, studentSemesters, studentSemesterRecord,
              studentRecordView = one semester or "all", requireStudent, studentCanSeeTeacher),
              grading.ts (server: requireTeacher, teacherSemesters, teacherSubjects, subjectGrading, studentGrading,
              bind/unbindBatch, saveGrades, teacherStudents, teacherStudentFilters, studentRecord; ASSIGNED = a teacher's students:
              in a batch bound to one of their subjects, or graded in one), grading-shared.ts (client-safe: GRADE_TYPES, parseGrades,
              gradeTotal, gradeAverages, subjectAverages, overallScore, homeSummary), dashboard.ts (counts, semesterChoices, pickDefault, semesterDetail, semesterRanking, rankStudents), academic-semester.ts (parse, create/update, get, list, semesterOptions), user.ts (listUsers, getUser, setUserDisabled), db.ts (sql; sets the global pg type parser so `numeric` arrives as a number: neon()'s `types` option is ignored by the HTTP driver 1.2.1), dates.ts (isRealDate, todayIso), teacher.ts, admin.ts, subject.ts, student.ts (client-safe:
              STATUSES, parseStudent), student-queries.ts (server: listStudents, getStudent), batch.ts
db/           schema.sql (fresh-database schema) and migrations/NNN-*.sql (applied with scripts/migrate.ts)
scripts/      *.test.ts self-checks against the real database; migrate.ts
```

Conventions:
- Validation lives in `lib/*` as pure `parse*` functions; server actions re-validate (never trust the client).
- Forms use `useActionState`; on success they call `useSavedRedirect(listPath)` → toast + redirect to the list.
  Errors stay on the form (`FieldError`, `role="alert"`). Returned `values` re-fill inputs after an error.
- Radio buttons and checkboxes in forms are **native inputs** styled with Tailwind, not Radix: React's form reset
  after an action would leave Radix state out of step with what is submitted.
- Pages that read request data (`searchParams`, `params`, DB reads) wrap that part in `<Suspense>`, or call
  `connection()` — `cacheComponents` refuses to prerender otherwise.
- List filters are GET forms keyed on the active filters (`key={pageHref(1)}`) so "Clear filters" resets inputs.
  Typing in a filter applies it after 400 ms; radios, checkboxes, selects and SearchSelect picks (it fires `change` on its hidden input) apply at once: `AutoFilter` (components/auto-filter.tsx, rendered by
  `FilterActions`) router.replaces to the form's URL and, after the keyed remount, puts focus, caret and keys typed meanwhile back.
- Lists are 10 per page using `count(*) OVER()` for the total.
- Register pages wrap their form in `FreshOnReturn` (components/fresh-on-return.tsx): Next keeps a visited page alive, so
  without it a register form reopens with the last registration's data.
- Navigating from code (`router.push/replace`) calls `startNavigationProgress()` first; a server-action form that
  redirects gets `data-navigates`. Loading fallbacks must use `Skeleton` (the bar waits for them to go).
- Update/delete actions call `revalidatePath`; create actions do not (so scripts can call them directly).
- Every export from a `"use server"` file becomes an endpoint — keep plain helpers in `lib/`. **Any action can be posted
  to any path**, so every action starts with `await requireRole("admin")` (or its role); route handlers check
  `getSession()` too. The proxy alone is not enough.
- Create logic lives in `lib/*` (`insertTeacher`, `insertAdmin`, `insertStudent`, `insertSubjects`); the `"use server"`
  action = `requireRole` + that function, so scripts can call the lib function directly.
- Writes to `admins`/`teachers`/`students` call `syncUserFromRoleTables(email)` afterwards (old and new email on an
  email change, `RETURNING email` on delete).
- Print / PDF: `@media print` in globals.css (white paper, exact colours, Lotties hidden, no break inside li/figure/dl,
  headings kept with what follows); `print:hidden` on the sidebar, PageHeader actions and the record's picker/button;
  `print:` variants give the record its desktop layout on paper. Admin and student records export the semester shown (or all)
  as an **official transcript of record** (components/records/Transcript.tsx, `hidden print:block`; SemesterRecord wraps the
  screen record in `contents print:hidden`): header (logo, school, S.Y), student info (photo, names, I.D. = id padded to 10
  digits, birthdate, batch, email), one table per semester (subject, units = `credit_hours`, total / 100 or INC, remark from
  `gradeRemark`/`GRADE_SCALE` in grading-shared: 90 Outstanding, 85 Very satisfactory, 80 Satisfactory, 75 Passed, else Failed,
  fewer than 4 grades = Incomplete), grading criteria, signature lines (Rose Depillo, Nathan Rullen; `SIGNERS`). `@page` A4,
  10 mm margins; two semesters of 10 subjects fit one page.
- Design: palette from the logo (charcoal `#2b2e33` sidebar, flame blue `#2e63cf` primary, paper `#f4f6f9`),
  Zilla Slab headings (`font-heading`), Geist body. Light mode only. Full time badge green, audit blue,
  inactive grey. Table headers sentence case, icon actions with tooltips.

## Data model and business rules

- Students, teachers and admins have an optional `photo` bytea + `photo_type` (JPEG/PNG/WebP ≤ 2 MB; `lib/photo.ts`
  parses it; an update keeps it unless a new file or "Remove current photo" is sent). Lists don't load or show it.
- `subjects.credit_hours` (migration 027): optional subject credit, whole hours 1–1000 (`parseCredit` in lib/subject-shared.ts,
  shared by the form and the server); each register row and the edit form have a "Credit (hours)" field, the list a Credit column ("40 h" / "–").
- `teachers` (unique email) and `subjects` (unique name) are not linked directly: what a teacher teaches is set per
  **academic semester** (the old `teacher_subjects` table is dropped by migration 013).
- `academic_semesters`: `year` (2000–2100) + `semester` (1/2), **`UNIQUE (year, semester)`** (duplicate → error toast +
  alert). `academic_semester_batches`: any batches, several per semester, and a batch can be in many semesters; the
  students take part through their batch. `academic_semester_teacher_subjects` (semester, teacher, subject): a teacher
  is in the semester when they have ≥ 1 subject there; a subject may go to several teachers. Batches and teachers are
  optional (plan first, fill later). All FKs cascade: deleting a batch/teacher/subject removes it from semesters;
  deleting a semester keeps them. Create is one statement, update one transaction (replace the link rows).
- **Gradings** (migration 014): `subject_batches` (semester, subject, batch) and `grades` (semester, subject, student:
  `attendance`, `assignments` (assignments and activities), `participation`, `exams` (midterm & final exam) each
  `numeric(5,2)` 0–25 or NULL = not given (migration 016, decimals since 025; labels + `short` headers in `GRADE_TYPES`), `comment` ≤ 2000, `updated_by`).
  Batches are bound to a subject by an **admin** (Semesters → Assign batches); teachers only see them.
  **The 4 grades are worked out, and teachers may override them** (`lib/final-grades.ts`, `syncGrades(semester, subject?)`, user's request): each =
  student's % × 25 with **2 decimals cut off, never rounded** (22.6565… → 22.65; `trunc(round(x, 10), 2)`, the inner round
  drops division noise), NULL when nothing to grade. Totals/averages likewise 2 decimals (`twoDecimals` in grading-shared,
  dashboard ranking `trunc(…, 2)`). attendance = (present + late) / (present + late + absent) over all
  weekly meetings of the subject (any teacher), excused left out; assignments = mean over weekly meetings of the % of points
  earned in that meeting's scored assignments; participation = mean of the weekly 0–100 scores; exams = mean of the midterm
  and final % (scored ones). The averages go to `*_avg` (migration 026); the final columns (read everywhere) follow them unless the type is in
  `edited` (the teacher saved a different value; saving blank or the average itself un-edits it). Stored in `grades` so every reader is unchanged; recomputed at the end of saveAttendance,
  saveParticipation, deleteMeeting, saveAssignment, deleteAssignment, saveExam, deleteExam (any new write to those
  sources must call it too). `saveGrades` (grades + comment, `parseGrades` 0–25 with ≤ 2 decimals) decides
  `edited` in SQL against the stored averages; sync-made rows have `updated_by` NULL ("Last saved by" shows only when set). `scripts/sync-grades.ts` recomputes every
  semester (run once after the deploy that introduced it).
  Keyed by semester + subject, so every teacher of that subject in that semester shares batches and grades (last save
  wins, "Last saved by" shown). Only the semester's batches can be bound; a student is graded when their batch is bound
  and still in the semester and they are not inactive. Unbinding keeps grades. Total = sum of given grades / 100.
- **Assignments** (migration 018): `assignments` (semester, subject, name ≤ 150, `due_on` date, `max_score` 1–1000,
  `updated_by`) and `assignment_scores` (assignment, student, whole `score` 0..max; no row = not scored). Keyed by semester +
  subject like grades (every teacher of the subject shares them). The form lists the students the subject grades
  (`gradedStudents`); saving writes only those (blank removes a score, others' scores are kept; a lower maximum is refused
  while an unlisted student's score is above it). A new assignment needs ≥ 1 bound batch; deleting cascades the scores.
  Feeds the 0–25 `grades.assignments` (see Gradings). Every assignment belongs to a **weekly
  meeting** (`meeting_id`, migration 021, ON DELETE CASCADE; nullable in the DB for the pre-deploy code, required by
  `parseAssignment`): create/move only into the teacher's own meeting of that semester; an edit by another teacher of the
  subject keeps the meeting (`meetingAllowed`). Assignments stay shared by the subject's teachers and show the meeting
  (+ its teacher when not yours). The 4 assignments made before 021 were deleted (user's choice). Each student may
  also have a **comment** (`assignment_scores.comment`, migration 023, ≤ 2000): a row holds a score, a comment or both
  (score NULL allowed, CHECK one of them); "scored" everywhere means `score IS NOT NULL` (list count, the
  meeting's %). Saving: score or comment → upsert both; neither → row removed.
- **Exams** (migration 024): `exams` (semester, subject, `kind` midterm|final, `held_on`, `max_score` 1–1000, `updated_by`;
  **`UNIQUE (academic_semester_id, subject_id, kind)`** = one midterm + one final per semester and subject) and `exam_scores`
  (exam, student, `score` 0..max or NULL, `comment` ≤ 2000, CHECK one of them). Keyed by semester + subject like assignments
  (shared by the subject's teachers); students = `assignmentStudents`; saving as `saveAssignment` (blank score + comment →
  row removed). The name is built, not stored. Feeds the 0–25 `grades.exams` (see Gradings).
- **Class work** (migration 020): `class_meetings` (teacher, semester, name ≤ 150, `held_on`) belong to **one teacher**
  (every query filters `teacher_id`; created only in a semester they teach in). `class_meeting_marks` (meeting, subject,
  student: `attendance` present|late|absent|excused, `assignments`/`participation` 0–100, NULL = not given). Students of
  a meeting + subject = the grading rule (`gradedStudents`); their "assignments" value = % of points earned in the
  meeting's assignments of the subject (`class_meeting_marks.assignments` is unused). Attendance % = (present + late) / (present + late + absent),
  excused left out (`meetingSummary` in lib/class-work-shared.ts). Deleting a meeting (its marks and
  assignments) or semester cascades. Attendance is saved per meeting + subject (`saveAttendance`: upsert for the students the subject grades, blank clears,
  other marks of the row kept); a meeting can't be deleted while it holds marks or assignments of a subject its
  teacher no longer teaches that semester (shared work; `deleteMeeting`; the list toasts why, naming the subjects: `meetingLockedSubjects`); participation score + `participation_comment` (migration 022, ≤ 2000) likewise
  (`saveParticipation`: the listed students' row values are replaced, attendance kept).
- **Score records**: a teacher's students = in a batch bound to one of their (semester, subject), or graded in one
  (inactive included; a later unbinding keeps graded students listed). The record's gauge counts 25 possible points per
  grade given, so a half-graded subject isn't shown as half failed; the bar chart averages a subject's totals across semesters.
- **Student records** (admin): a student's semesters = those including their batch, plus any with their grades; a
  semester's subjects = their batch bound to the subject (batch still in the semester) or graded in it — the score-records
  rule without a teacher filter. Each subject shows every teacher of it in that semester.
- `students`: first/middle(optional)/last name, date of birth, `status` in `audit | full_time | inactive | graduated`,
  `enrollment_date` (required for every status), optional `photo` bytea + `photo_type` (JPEG/PNG/WebP ≤ 2 MB),
  `batch_id` (nullable, `ON DELETE SET NULL`).
- `batches`: `number`, `year` (2000–2100), `semester` (1 or 2). **`UNIQUE (year, semester)`**: a year and
  semester has at most one batch, whatever its number. A duplicate is refused with an error toast naming the
  batch that holds the period (`duplicatePeriodMessage`).
- A student is in **at most one batch**. **Inactive students can be in a batch** (history).
- Batches list filters: student name (any member's "first middle last", inactive included; `listBatches` `student`), number, year.
- Batch form offers students with no batch (any status) plus, when editing, the batch's own members.
  Create/update batch is all-or-nothing (division-by-zero guard → code 22012 if a chosen student was taken).
  Deleting a batch keeps its students and frees them.
- **Automatic batch** (`batchPeriod` in `lib/batch.ts`): 1st semester = January–May, 2nd = June–December, in
  the enrollment date's own calendar year (inverted in Dec 2026, migration 028 swapped the stored numbers). On registration the student joins the matching batch if one
  exists; on edit only if the student has no batch and the enrollment date changed. An edit never moves a
  student out of a batch. The toast says what happened.

- `admins`: you can't delete your own admin record (no button on your row, `deleteAdmin` refuses it), which also keeps
  the last admin. Full name, email (unique, lowercased), date of birth, `created_at` (registered) and `updated_at`
  (last modified). `updated_at` has no trigger: `updateAdmin` sets it with `updated_at = now()`. Admin/teacher/student roles are derived from which table holds the email.
  The list shows both timestamps in UTC; filters are name and email.

- `students.email`: required by the form, nullable in the DB (older rows), unique on `lower(email)`.
- **Student status** (migrations 030 + 031, rules in `lib/student-status-shared.ts`): a student's semesters = their current batch's
  semesters from when they joined it (`students.batch_joined_on`, NULL = from its start) up to a withdrawal marked since then,
  + any with their grades + any with an admin withdrawal mark (`student_withdrawals`, so a withdrawn semester stays after a batch
  change; `STUDENT_SEMESTERS` in lib/student-records.ts, `SEMESTER_KEY`/`DATE_KEY` = periodKey in SQL). A trigger on
  `students.batch_id` (`students_batch_change`, every write path) keeps the old membership in `student_batch_history` and dates
  the new join, so each tile shows the batch it was taken in (current batch from its join, else the latest history batch in that
  semester). Marking a withdrawal sets the student **inactive** (`status_before_withdrawal` kept; refused for a graduated student);
  removing it restores that status while they are still inactive. A returning student is reactivated and moved to the new batch
  on the Students screen (example: completed S1, withdrew S2, came back at a later batch's 2nd semester → 5 tiles). "Not taken
  yet" tiles pad to 4 non-withdrawn semesters. Each semester: withdrawal mark → Withdrawal;
  every subject (STUDENT_ROWS) with all 4 grades → Completed; else In progress while current/future, Not completed once
  ended. Start date derived: 1st = Jan 1, 2nd = Jun 1. Graduation needs 4 completed semesters (`GRADUATION_SEMESTERS`)
  and the internship completed (`students.internship_on`, `internship_status` NULL = not completed; its status is locked
  to not completed and its date hidden below 4; setInternship refuses any change then). Graduating sets `students.status = 'graduated'`, `graduated_on` (gold
  `GraduatedBadge` on every record hero, kept when the student re-enrolls e.g. as audit) and `status_before_graduation`
  (undo restores it). Graduated is a 4th student status: only the Student status screen sets it (insert/update refuse a
  switch to it; the form offers it only to a student who has it), it's in the Students/Student records filters and the
  dashboard status bar; graduated students are left out of current classes like inactive ones (gradedStudents, batch
  student counts, dashboard batch panels, auto batch join, batch form candidates) but kept in rankings and records.

### Sign-in (invite-only; see `lib/auth/`)
- People exist only in the role tables. `users` (one per email, `password_hash` NULL = first sign-in pending) and
  `user_roles` (role + `profile_id`, not a real FK) mirror them via `syncUserFromRoleTables` (idempotent, one
  transaction): username from the highest role (admin > teacher > student; students = first middle last); removed
  role → role row deleted + that user's sessions ended; email in no role table (e.g. the old email after an email change)
  → the user is **deleted** (sessions, roles, tokens cascade; `grades.updated_by` → NULL, shown as "a former user";
  audit `user_deleted`). If the email comes back later it is a new account (first sign-in again). `users.is_active` is legacy.
- **Inactive (admin block)**: `users.disabled_at`, set on the Users page. It is separate from the legacy `is_active`.
  User statuses: active, inactive, pending first sign-in (no "no roles": such accounts no longer exist). Every `is_active` check also requires `disabled_at IS NULL` (session lookup, token use, setup/reset
  emails, account). Inactivating deletes the user's sessions. Login step 2 says "Your account is inactive…" only after the
  correct password; a wrong password still gets the generic error.
- `/login` step 1 always answers the same; sync + setup email run in `after()`. Step 2 errors are always
  "Invalid email or password." (dummy Argon2 verify when no user). 5 failures → lock 15 min, doubling.
- Rate limits (`auth_rate_limits`, fixed 15-min windows) for each step: 5 per email and **40 per IP** (`IP_RATE_MAX`: a
  school/event Wi-Fi puts everyone behind one public IP; at 5 per IP one shared network locked every password user out
  for ~45 min in Dec 2026). A rate-limited password step says "Too many sign-in attempts…" (not the generic error, which
  made people reset and retry). Setting a password (setup or reset link) clears that email's `email:`/`password:` limits
  along with the lockout; a reset link also removes the user's passkeys (audit `passkeys_cleared` {by: "reset"}).
  Malformed and rate-limited password steps skip the dummy Argon2 (their answers differ anyway). Setup emails 1 per 5 min and 5 per day (counted from `password_setup_tokens`). IP = first
  `x-forwarded-for` (trusted only behind Vercel).
- Password rules (`lib/auth/password-rules.ts`, shared by the form and the server): 8–15 characters, a capital
  letter, a lowercase letter, a special character (not a letter, digit or space) and not a common password
  (`@zxcvbn-ts/language-common` list, compared lowercased with symbols removed). The set-password form shows the
  checklist (met items crossed out, animated) and a strength bar; the button stays disabled until all are met.
  Sign-in accepts up to 128 characters so passwords set under the earlier 12–128 rule still work.
- Tokens: `<id>.<32-byte secret>`, SHA-256 stored, 60 min, single use, newer supersedes older; GET `/set-password`
  never touches the DB, the POST consumes it. No auto-login after setting a password. `purpose`: `setup` (first
  sign-in, only if the account has no password) or `reset` (forgotten password, may replace it; also clears a lockout).
- Same EmailJS template for both: `subject` = "First Login RCSM" (setup) or "Reset password - RCSM" (reset)
  (`EMAIL_SUBJECT` in `lib/auth/first-sign-in.ts`). `/forgot-password` answers the same for every email; an account
  that never set a password gets the first sign-in email from it. Cooldown/day cap are shared by both kinds.
- Sessions: `sessions` table (id = SHA-256 of the cookie `rcsm_session`), roles re-read every request; idle 30 min /
  absolute 12 h, or 15 min / 8 h when the user holds admin. Role homes: admin `/`, teacher `/teacher`, student `/student`.
- Avatar: `users.photo`/`photo_type`, copied **once** when the first password is set (`consumeSetupToken`, only if
  the account had no password): admins → teachers → students, first with a photo. Independent afterwards (role-table
  photo edits and password resets don't touch it). Sidebar shows it from `/account/photo` (own avatar, any role —
  `requiredRole` returns null for `/account/*`), else `GenericAvatar`.
- Username and avatar belong to the user once the first password is set: the sync only overwrites `username`
  while `password_hash` is NULL. Changing the password (`lib/auth/account.ts`) needs the current one, is rate
  limited per user, must differ from the current one, and ends the user's other sessions (this one stays).
- **Biometric sign-in** (WebAuthn passkeys, migration 019, `lib/auth/passkey.ts`): optional, beside the password. The
  device keeps the private key behind its fingerprint/face/PIN check; `user_passkeys` stores only the public key + counter.
  RP id/origin come from `APP_BASE_URL` (passkeys work only on that domain; `localhost` for tests). **Password first on
  each device**: enrolling needs a session with `sessions.method = 'password'`, and sets the httpOnly `rcsm_device`
  cookie (400 days, kept on sign-out) whose hash is on the passkey row; sign-in offers and accepts only passkeys whose
  `device_hash` matches, so a passkey synced to another phone still needs a password sign-in there. The login page shows
  "Sign in with biometrics" only if this browser has a passkey and `isUserVerifyingPlatformAuthenticatorAvailable()`.
  Challenges are single-use (DELETE … RETURNING), 5 min, user-bound for enrollment; user verification required; counter
  must go up. Passkey sign-in applies the same account rules (is_active, disabled_at → inactive message, lock) and
  rate limit (`passkey:ip:` 20 / 15 min); audits `login_success`/`login_failure` with `method`, `passkey_added`/`removed`.
  After a password sign-in on a non-enrolled device `completeLogin` sets `rcsm_offer_biometrics` (readable, 10 min) and
  the layout prompt offers enrollment once; "Not now" is kept in localStorage. Deleting a user cascades its passkeys.
  Admins can remove all of a user's devices on Users → details (`deleteAllPasskeys`, audit `passkeys_cleared` {by, count});
  password and sessions are untouched.
- `auth_audit` logs events (never passwords, tokens or links). Security headers + CSP are in `next.config.ts`.
- First admin / repair: `scripts/seed-admin.ts --name … --email … --dob …`; `scripts/backfill-users.ts` re-syncs all.
  **Editing `admins`/`teachers`/`students` directly in SQL skips the sync** (e.g. a changed email leaves the old
  account active): run `scripts/backfill-users.ts` afterwards.

## Running checks in this sandbox

Node's `fetch` (used by the Neon driver) needs the proxy flags here; Vercel does not.

```bash
NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npx --yes tsx scripts/batches.test.ts
```

Same prefix for `student-status`, `admin-grading`, `pending-work`, `rankings`, `final-grades`, `exams`, `class-work`, `passkeys`, `assignments`, `student-records`, `gradings`, `dashboard`, `students`, `teachers`, `subjects`, `batches`, `academic-semesters`, `admins`, `users`, `auth` tests and for `scripts/migrate.ts db/migrations/<file>.sql`.
The sign-in browser test starts its own `next start` (run `npm run build` first; emails go to a local outbox file):

```bash
NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt NODE_PATH=$(npm root -g) NO_PROXY=localhost,127.0.0.1 no_proxy=localhost,127.0.0.1 node scripts/auth-e2e.test.mjs
```
`npm run build` and `npm run lint` must pass (the build type-checks `scripts/` too). For browser checks, run
`npx next start -p 3100` with the same env prefix and drive it with Playwright (installed globally); stop it
with `pkill -f next-server` (killing `npx` alone leaves the server running).

**Test data rules (shared database with real data):** test batches use years **2085–2100** and are cleaned with
`DELETE FROM batches WHERE year >= 2085`; test students use recognisable last names and enrollment dates in
those years, so they never auto-join a real batch. Test people use `@…test.example.com` emails (`@authtest`,
`@tchtest`, `@admtest`, `@stutest`); clean up their `users` and `auth_audit` rows too (the sync creates them).
Always clean up and confirm real rows are unchanged.
Never register or edit records on the live site.

Network: the sandbox allowlists the Neon hosts (`ep-royal-hall-bd9gqks6-pooler...`, `api.c-8.us-east-2.aws.neon.tech`
— the driver calls the `api.` host), `api.vercel.com`, `ui.shadcn.com` and `api.emailjs.com`. Saving the
environment in the Claude settings UI has dropped a host added by tool before: re-check the list if a host is refused.

Email (EmailJS) troubleshooting — the app logs only the status (`EmailJS send failed with status N`) and writes
`setup_email_sent` / `setup_email_failed` to `auth_audit`:
- 400 "template ID not found": wrong `EMAILJS_TEMPLATE_ID`, or a template from another EmailJS account than the keys.
- 412: the Gmail service in EmailJS lost its authorisation → EmailJS dashboard → Email Services → Reconnect.
- The sandbox's env vars (Claude environment settings) load only when the session starts; edits made mid-session
  are not visible here. Vercel has its own copies (Production/Preview/Development) — to test with those without
  touching production, deploy the branch as a **preview** (`create_deployment` without `target`).
- Never send real emails from tests: the test scripts use `EMAIL_TRANSPORT=outbox`.

## Migrations

Write `db/migrations/NNN-description.sql` (statements end with `;` at line end; one transaction), update
`db/schema.sql` to match, apply with `scripts/migrate.ts`, then verify with a query. Migrations applied so far:
001 teacher_subjects, 002 inquiry→inactive, 003 enrollment date required, 004 batches, 005 unique (year,
semester), 006 admins, 007 auth (users, user_roles, tokens, sessions, rate limits, audit, students.email; followed by
`scripts/backfill-users.ts`), 008 token purpose (setup | reset), 009 admin/teacher photos, 010 users.photo (avatar), 011 users.disabled_at (admin block), 012 academic semesters, 013 drop teacher_subjects (applied after
the deploy that stopped reading it), 014 gradings (subject_batches, grades), 015 delete accounts whose email is in no role table, 016 new grade columns (attendance, assignments, exams), 017 drop the old grade columns (midterm, presence, final_exam;
it also deleted the 9 old-type grade rows). 016b-clear-old-grades.sql was never run and is obsolete: it reads the dropped
columns and would fail. 018 assignments (assignments, assignment_scores), 019 passkeys (user_passkeys, webauthn_challenges, sessions.method), 020 class work (class_meetings, class_meeting_marks), 021 assignments.meeting_id (deleted the 4 existing assignments), 022 class_meeting_marks.participation_comment, 023 assignment_scores.comment (score nullable, score-or-comment check), 024 exams (exams, exam_scores), 025 grades columns → numeric(5,2), 026 grades *_avg + edited (teacher overrides), 027 subjects.credit_hours, 028 swap semester numbers 1↔2 on batches and
academic_semesters (the 1st semester became Jan–May; applied after the deploy of the new rule). 029 assignments.generic + unique index per meeting + subject (the admin's weekly assignment; marked the 2 existing ones). 030 student status
(students.status adds 'graduated'; graduated_on, status_before_graduation, internship_on, internship_status; student_withdrawals). 031 batch history (students.batch_joined_on, status_before_withdrawal, student_batch_history + the students_batch_change trigger). A migration that removes something production code still reads must wait
for that code's deploy, since the database is shared. Production uses the same database, so a migration is live immediately — note it in the PR.

## Git, PRs and deployment

- Work on branch `claude/cool-bell-cruur4`; push there. Open a PR into **`develop`** only when the user asks,
  and merge only when asked. No PR template exists. Keep model names out of commits/PRs.
- Before committing: lint, build, self-checks, browser check of the changed flow, scan the diff for secrets.
- The Vercel production branch is **`develop`**: merging a PR into `develop` deploys to production by itself, and
  pushes to the working branch only make previews. After a merge, check the new production deployment (below).
  A manual redeploy, only when asked: Vercel MCP `create_deployment` (teamId `team_3kcP2W0ShwMi0Oim9pDsdhht`, project `prj_50rccCSxjXk3X3sRjA2rwQ1Az26G`,
  `target: "production"`, gitSource github `AndreQuintero/rcsm-grading-system` ref `develop`). Poll
  `get_deployment` until READY, confirm `rcsm-grading-system.vercel.app` is in the aliases, then check a page
  with `web_fetch_vercel_url` and `get_runtime_errors`. The site sits behind Vercel deployment protection.

## Working with the user

- Screenshots: send them only for **major** features (the user said not every feature needs one). When you do,
  take them with Playwright at deviceScaleFactor 2, review them, send with SendUserFile, and say clearly when
  they contain temporary test data. For smaller features, report what was verified instead.
- State assumptions and decisions you made; the user corrects rules mid-task (e.g. inactive students in batches).
- Open items: the student home is a placeholder (students have My records; teachers have Home, Gradings, Assignments, Score records); production needs `APP_BASE_URL` (also the biometric sign-in domain) and the EmailJS vars, or nobody can
  get a setup link.
- Graphify MCP tools index this repo (`AndreQuintero/rcsm-grading-system`); check the index commit against
  `git rev-parse HEAD` before trusting it.
