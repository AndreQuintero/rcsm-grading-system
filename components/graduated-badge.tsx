import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

const monthYear = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

// Gold "Graduated" badge, kept on the record even when a graduated student enrolls again.
export function GraduatedBadge({ on, className }: { on: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-300", className)}>
      <GraduationCap className="size-3.5" aria-hidden="true" />
      Graduated · {monthYear(on)}
    </span>
  );
}
