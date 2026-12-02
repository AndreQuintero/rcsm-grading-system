import { neon, types } from "@neondatabase/serverless";

// numeric columns (the 2-decimal final grades) arrive as numbers, not strings; every other numeric the app reads is
// cast in SQL (::int / ::float), so this only changes how those grades are parsed. (neon()'s `types` option is ignored
// by the HTTP driver in this version, so the shared parser is set instead.)
types.setTypeParser(types.builtins.NUMERIC, parseFloat);

export const sql = neon(process.env.DATABASE_URL!);
