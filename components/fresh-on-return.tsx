"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

// Next keeps a visited page alive (React Activity), so a register form would reopen with the last registration's
// data. A hidden page's effects run again when it is shown: remount the form then, so each visit starts empty.
export function FreshOnReturn({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) setVisit((v) => v + 1);
    shown.current = true;
  }, []);
  return <Fragment key={visit}>{children}</Fragment>;
}
