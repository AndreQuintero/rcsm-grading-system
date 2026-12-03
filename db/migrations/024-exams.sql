-- Midterm & final exams: per academic semester + subject (shared by every teacher of that subject in that semester, like
-- assignments), at most one of each kind. The name is not stored: it is built from the subject, kind and period.
-- A row of exam_scores holds a score (0..max_score, checked by the app), a comment, or both.
CREATE TABLE IF NOT EXISTS exams (
  id serial PRIMARY KEY,
  academic_semester_id int NOT NULL REFERENCES academic_semesters(id) ON DELETE CASCADE,
  subject_id int NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('midterm', 'final')),
  held_on date NOT NULL,
  max_score smallint NOT NULL CHECK (max_score BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by int REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (academic_semester_id, subject_id, kind)
);
CREATE TABLE IF NOT EXISTS exam_scores (
  exam_id int NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id int NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  score smallint CHECK (score BETWEEN 0 AND 1000),
  comment text CHECK (char_length(comment) <= 2000),
  CHECK (score IS NOT NULL OR comment IS NOT NULL),
  PRIMARY KEY (exam_id, student_id)
);
CREATE INDEX IF NOT EXISTS exam_scores_student_idx ON exam_scores (student_id);
