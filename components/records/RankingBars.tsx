import Link from "next/link";
import { Avatar } from "@/app/_dashboard/Avatar";
import { ordinal } from "@/lib/dates";
import { cn } from "@/lib/utils";

const one = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const SHOWN = 5;

// Best students as horizontal bars (single series, flame blue; the 1st place solid, the rest a lighter step). Every
// bar carries its place, avatar, name and value as text, so nothing is told by colour alone; each row links to the record.
// Ties past the 5th row are counted below instead of drawn.
export function RankingBars({ rows, max, href, label }: {
  rows: { id: number; name: string; score: number; place: number; batch: string | null; hasPhoto: boolean }[];
  max: number; href: (id: number) => string; label: string;
}) {
  if (!rows.length) return <p className="rounded-2xl bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">No grades yet.</p>;
  const more = rows.length - SHOWN;
  return (
    <figure className="flex flex-col gap-1">
      <ol className="-mx-2 flex flex-col gap-1" aria-label={label}>
        {rows.slice(0, SHOWN).map((r) => (
          <li key={r.id}>
            <Link
              href={href(r.id)}
              aria-label={`${ordinal(r.place)}: ${r.name}${r.batch ? `, ${r.batch}` : ""}, ${one(r.score)} out of ${max}`}
              className="group grid grid-cols-[1.75rem_2rem_1fr_auto] items-center gap-x-2 sm:grid-cols-[2.25rem_2.5rem_1fr_auto] sm:gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <span className="row-span-2 text-xs font-bold text-muted-foreground tabular-nums">{ordinal(r.place)}</span>
              <Avatar src={r.hasPhoto ? `/students/${r.id}/photo` : null} className="row-span-2 size-8 sm:size-10" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{r.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{r.batch ?? "No batch"}</span>
              </span>
              <span className="text-sm font-medium tabular-nums">{one(r.score)}<span className="text-muted-foreground max-sm:hidden"> / {max}</span></span>
              <span className="col-span-2 h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <span
                  className={cn("block h-full rounded-full transition-colors group-hover:bg-primary group-focus-visible:bg-primary", r.place === 1 ? "bg-primary" : "bg-primary/55")}
                  style={{ width: `${Math.max((r.score / max) * 100, 1)}%` }}
                />
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {more > 0 && <figcaption className="px-0.5 text-xs text-muted-foreground">and {more} more tied</figcaption>}
    </figure>
  );
}
