"use client";

import { BookOpen, CalendarRange, Check, ChevronDown, LoaderCircle, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { startNavigationProgress } from "@/app/NavigationProgress";
import { cn } from "@/lib/utils";

type Choice = { id: number | string; label: string; current: boolean };

// Every typed word must appear in the label, any order, any case ("2nd 2026" finds "2026 – 2nd semester").
export function matchChoices<T extends { label: string }>(choices: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return choices.filter((c) => words.every((w) => c.label.toLowerCase().includes(w)));
}

// Picking a semester changes ?semester= so the server renders that semester's teachers and batches.
// basePath gets ?semester=<id>; pathTemplate (e.g. "/student-records/5/{id}") puts the id in the path instead.
// kind "subject" is the same pill for a subject (book icon, "Subject" label); pass a pathTemplate with it.
// The list has a search box: type to narrow it (not a Radix Select, whose typeahead and focus fight an input).
export function SemesterSelect({ choices, value, basePath = "/", pathTemplate, kind = "semester" }: {
  choices: Choice[]; value: number | string; basePath?: string; pathTemplate?: string; kind?: "semester" | "subject";
}) {
  const Icon = kind === "subject" ? BookOpen : CalendarRange;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [alignRight, setAlignRight] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selected = choices.find((c) => String(c.id) === String(value));
  const matches = matchChoices(choices, query);
  const activeChoice = matches[Math.min(active, matches.length - 1)];

  const show = () => {
    setQuery("");
    setActive(Math.max(0, choices.findIndex((c) => c === selected)));
    // open toward the side with room: a pill on the right half of the screen grows leftwards, else rightwards
    const r = triggerRef.current?.getBoundingClientRect();
    setAlignRight(!r || r.left + r.width / 2 > window.innerWidth / 2);
    setOpen(true);
  };
  const close = (refocus = false) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const pick = (c: Choice) => {
    close(true);
    if (c === selected) return;
    const v = String(c.id);
    startNavigationProgress();
    start(() => router.replace(pathTemplate ? pathTemplate.replace("{id}", v) : `${basePath}?semester=${v}`, { scroll: false }));
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, active, query]);

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => Math.max(0, Math.min(matches.length - 1, Math.min(a, matches.length - 1) + step)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeChoice) pick(activeChoice);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") {
      close();
    }
  };

  return (
    <div ref={rootRef} className="relative w-fit max-w-full">
      <button
        ref={triggerRef}
        type="button"
        aria-label={kind === "subject" ? "Subject" : "Academic semester"}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (!open && e.key === "ArrowDown") {
            e.preventDefault();
            show();
          }
        }}
        className="flex h-11 items-center gap-2.5 rounded-full bg-sidebar py-0 pr-4 pl-1.5 text-sm font-medium whitespace-nowrap text-white shadow-[0_8px_24px_-8px_rgba(43,46,51,0.55)] outline-none transition-[background-color,box-shadow] hover:bg-sidebar/90 focus-visible:ring-3 focus-visible:ring-sidebar-ring/60"
      >
        <span className="grid size-8 place-items-center rounded-full bg-white/10">
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Icon className="size-4" aria-hidden="true" />}
        </span>
        <span className="truncate">{selected?.label}</span>
        {selected?.current && <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success">Now</span>}
        <ChevronDown className={cn("size-4 text-white/70 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <div className={cn("absolute top-full z-50 mt-1.5 w-max max-w-[calc(100vw-2rem)] min-w-64 rounded-2xl bg-popover p-1.5 text-popover-foreground shadow-xl ring-1 ring-foreground/10 animate-in fade-in-0 zoom-in-95", alignRight ? "right-0" : "left-0")}>
          <div className="relative mb-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              autoFocus
              role="combobox"
              aria-label={kind === "subject" ? "Search subjects" : "Search semesters"}
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeChoice ? `${listId}-${matches.indexOf(activeChoice)}` : undefined}
              autoComplete="off"
              value={query}
              placeholder={kind === "subject" ? "Search subjects…" : "Search semesters…"}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKey}
              className="h-9 w-full rounded-xl border border-input bg-transparent pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
          </div>
          <ul ref={listRef} id={listId} role="listbox" className="max-h-72 overflow-auto">
            {matches.map((c, i) => (
              <li
                key={c.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={c === selected}
                data-active={c === activeChoice}
                // mousedown + preventDefault keeps focus in the search box until the pick
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(c);
                }}
                onMouseMove={() => setActive(i)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-xl py-2 pr-8 pl-3 text-sm relative",
                  c === activeChoice && "bg-accent text-accent-foreground",
                )}
              >
                {c.label}
                {c.current && <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success">Now</span>}
                {c === selected && <Check className="absolute right-2.5 size-4" aria-hidden="true" />}
              </li>
            ))}
            {matches.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No matches</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
