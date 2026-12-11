-- Student status: a returning student keeps every semester they took, with the batch they were in, and a withdrawal
-- sets the student to inactive (undo restores status_before_withdrawal). Additive.
ALTER TABLE students ADD COLUMN batch_joined_on date;
ALTER TABLE students ADD COLUMN status_before_withdrawal text CHECK (status_before_withdrawal IN ('audit', 'full_time'));
CREATE TABLE student_batch_history (
  id serial PRIMARY KEY,
  student_id int NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  batch_id int NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  joined_on date,
  left_on date NOT NULL
);
CREATE INDEX student_batch_history_student ON student_batch_history (student_id);
-- Every batch change (student form, batch form, automatic join, a deleted batch) keeps the old membership and dates
-- the new one; NULL joined date = from the batch's start. A deleted batch leaves no history row.
CREATE FUNCTION students_batch_change() RETURNS trigger AS $$
BEGIN IF OLD.batch_id IS NOT NULL AND EXISTS (SELECT 1 FROM batches WHERE id = OLD.batch_id) THEN INSERT INTO student_batch_history (student_id, batch_id, joined_on, left_on) VALUES (OLD.id, OLD.batch_id, OLD.batch_joined_on, current_date); END IF; NEW.batch_joined_on := CASE WHEN NEW.batch_id IS NULL THEN NULL ELSE current_date END; RETURN NEW; END
$$ LANGUAGE plpgsql;
CREATE TRIGGER students_batch_change BEFORE UPDATE OF batch_id ON students
  FOR EACH ROW WHEN (NEW.batch_id IS DISTINCT FROM OLD.batch_id) EXECUTE FUNCTION students_batch_change();
