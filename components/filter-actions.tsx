import { Search, X } from "lucide-react";
import Link from "next/link";
import { AutoFilter } from "@/components/auto-filter";
import { Button } from "@/components/ui/button";

// Filter / Clear filters row for the list pages; Clear only shows while a filter is active.
// Typing in a filter applies it by itself after a short pause (AutoFilter); the button stays for keyboard/no-JS use.
export function FilterActions({ clearHref, filtered }: { clearHref: string; filtered: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <AutoFilter />
      {filtered && (
        <Button variant="ghost" asChild>
          <Link href={clearHref}>
            <X aria-hidden="true" />
            Clear filters
          </Link>
        </Button>
      )}
      <Button type="submit">
        <Search aria-hidden="true" />
        Filter
      </Button>
    </div>
  );
}
