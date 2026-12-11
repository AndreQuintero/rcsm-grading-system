-- Student status screen: a Graduated status, graduation and internship on the student, and the admin's withdrawal
-- mark per semester. Additive: the code before this deploy never writes 'graduated'.
ALTER TABLE students DROP CONSTRAINT students_status_check;
ALTER TABLE students ADD CONSTRAINT students_status_check CHECK (status IN ('audit', 'full_time', 'inactive', 'graduated'));
ALTER TABLE students ADD COLUMN graduated_on date;
ALTER TABLE students ADD COLUMN status_before_graduation text CHECK (status_before_graduation IN ('audit', 'full_time', 'inactive'));
ALTER TABLE students ADD COLUMN internship_on date;
ALTER TABLE students ADD COLUMN internship_status text CHECK (internship_status IN ('in_progress', 'completed', 'withdrawal'));
CREATE TABLE student_withdrawals (
  student_id int NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  academic_semester_id int NOT NULL REFERENCES academic_semesters(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, academic_semester_id)
);
