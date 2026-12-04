// Client-safe subject rules (the form and the server share them).
export const CREDIT_MAX = 1000;
export const CREDIT_ERROR = `Credit must be whole hours from 1 to ${CREDIT_MAX}, or left empty.`;

// Optional subject credit in hours: blank → null; else a whole number 1–1000. Validates untrusted input.
export function parseCredit(raw: unknown): { credit: number | null; error?: undefined } | { error: string; credit?: undefined } {
  const t = String(raw ?? "").trim();
  if (t === "") return { credit: null };
  if (!/^\d{1,4}$/.test(t) || Number(t) < 1 || Number(t) > CREDIT_MAX) return { error: CREDIT_ERROR };
  return { credit: Number(t) };
}
