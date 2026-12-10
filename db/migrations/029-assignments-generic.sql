-- The admin's weekly "Assignments and activities" assignment (admin Gradings → Weekly grades) is marked by a flag,
-- not found by name, so a teacher's assignment with the same name is never written over. One per week and subject.
ALTER TABLE assignments ADD COLUMN generic boolean NOT NULL DEFAULT false;
UPDATE assignments SET generic = true WHERE name = 'Assignments and activities' AND max_score = 100 AND meeting_id IS NOT NULL;
CREATE UNIQUE INDEX assignments_generic_week ON assignments (meeting_id, subject_id) WHERE generic;
