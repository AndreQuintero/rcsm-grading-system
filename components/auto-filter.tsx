"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { startNavigationProgress } from "@/app/NavigationProgress";

const DELAY_MS = 400;

// What the user was typing when we navigated: the list form is keyed on its filters, so it remounts and
// would drop focus and any keys typed while the page loaded.
let pending: { search: string; name: string; value: string; caret: number | null } | null = null;

function filterHref(form: HTMLFormElement, path: string) {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    if (typeof value === "string" && value.trim() !== "") params.append(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

// Submits the surrounding GET filter form a moment after the user stops typing, and at once on a click or a pick.
export function AutoFilter() {
  const anchor = useRef<HTMLSpanElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const submit = () => {
      const href = filterHref(form, form.getAttribute("action") || pathname);
      const here = window.location.pathname + window.location.search;
      if (href === here) return;
      const field = document.activeElement;
      pending =
        field instanceof HTMLInputElement && field.form === form && field.name
          ? { search: new URL(href, window.location.href).search, name: field.name, value: field.value, caret: field.selectionStart }
          : null;
      startNavigationProgress();
      router.replace(href, { scroll: false });
    };

    // Back after a remount: put focus, caret and any keys typed meanwhile back into the field.
    if (pending && pending.search === window.location.search) {
      const field = form.elements.namedItem(pending.name);
      if (field instanceof HTMLInputElement) {
        if (field.value !== pending.value) {
          field.value = pending.value;
          timer = setTimeout(submit, DELAY_MS);
        }
        field.focus();
        if (pending.caret !== null) field.setSelectionRange(pending.caret, pending.caret);
      }
    }
    pending = null;

    const onInput = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.type === "hidden") return;
      clearTimeout(timer);
      // A click (radio, checkbox) is a finished choice: apply it now; only typing waits for the pause.
      if (target.type === "radio" || target.type === "checkbox") return submit();
      timer = setTimeout(submit, DELAY_MS);
      // Keep the latest text so a remount mid-request doesn't lose it.
      if (pending && pending.name === target.name) {
        pending.value = target.value;
        pending.caret = target.selectionStart;
      }
    };
    const onChange = (event: Event) => {
      // native selects, and SearchSelect's hidden input when a choice is picked
      const target = event.target;
      if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === "hidden")) {
        clearTimeout(timer);
        submit();
      }
    };
    form.addEventListener("input", onInput);
    form.addEventListener("change", onChange);
    return () => {
      clearTimeout(timer);
      form.removeEventListener("input", onInput);
      form.removeEventListener("change", onChange);
    };
  }, [router, pathname]);

  return <span ref={anchor} hidden />;
}
