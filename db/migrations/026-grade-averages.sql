-- Final grades: the worked-out semester average of each type is kept apart from the final grade, so a teacher can
-- set a different final grade. `edited` lists the types whose final grade the teacher set (the others follow the average).
ALTER TABLE grades ADD COLUMN IF NOT EXISTS attendance_avg numeric(5,2) CHECK (attendance_avg BETWEEN 0 AND 25),
  ADD COLUMN IF NOT EXISTS assignments_avg numeric(5,2) CHECK (assignments_avg BETWEEN 0 AND 25),
  ADD COLUMN IF NOT EXISTS participation_avg numeric(5,2) CHECK (participation_avg BETWEEN 0 AND 25),
  ADD COLUMN IF NOT EXISTS exams_avg numeric(5,2) CHECK (exams_avg BETWEEN 0 AND 25),
  ADD COLUMN IF NOT EXISTS edited text[] NOT NULL DEFAULT '{}';
UPDATE grades SET attendance_avg = attendance, assignments_avg = assignments, participation_avg = participation, exams_avg = exams;
