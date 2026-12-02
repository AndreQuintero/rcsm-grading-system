-- Final grades become decimals with 2 places (worked out as % × 25, truncated: 22.6565… → 22.65) instead of whole
-- numbers. The 0–25 CHECKs still apply. The app parses numeric as a number (lib/db.ts).
ALTER TABLE grades ALTER COLUMN attendance TYPE numeric(5,2), ALTER COLUMN assignments TYPE numeric(5,2),
  ALTER COLUMN participation TYPE numeric(5,2), ALTER COLUMN exams TYPE numeric(5,2);
