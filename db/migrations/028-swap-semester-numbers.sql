-- The semester numbering is inverted: the 1st semester is now January–May and the 2nd June–December (it was the
-- other way round). Swap the stored numbers so every batch and academic semester keeps its months.
-- The unique keys are dropped for the swap: a year holding both semesters would collide row by row.
ALTER TABLE batches DROP CONSTRAINT batches_year_semester_key;
ALTER TABLE academic_semesters DROP CONSTRAINT academic_semesters_year_semester_key;
UPDATE batches SET semester = 3 - semester;
UPDATE academic_semesters SET semester = 3 - semester;
ALTER TABLE batches ADD CONSTRAINT batches_year_semester_key UNIQUE (year, semester);
ALTER TABLE academic_semesters ADD CONSTRAINT academic_semesters_year_semester_key UNIQUE (year, semester);
