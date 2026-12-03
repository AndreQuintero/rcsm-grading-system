-- Optional subject credit: a whole number of hours (1–1000), NULL = not set.
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS credit_hours int CHECK (credit_hours BETWEEN 1 AND 1000);
