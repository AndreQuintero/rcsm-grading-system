"use client";

import { GraduationCap, Undo2, UserMinus } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { INTERNSHIP_STATUSES, PROGRESS, type Progress } from "@/lib/student-status-shared";
import { graduationAction, internshipAction, withdrawalAction } from "./actions";

type Result = { error?: string; message?: string };
const report = (r: Result) => {
  if (r.error) toast.error(r.error);
  else toast.success(r.message);
};
// Runs an action and reports it, also when it throws (network, server error).
const attempt = async (run: () => Promise<Result>) => {
  try {
    report(await run());
  } catch {
    report({ error: "Something went wrong. Try again." });
  }
};

// A small button that asks before running a status change.
function Confirm({ trigger, title, text, confirm, run }: { trigger: ReactNode; title: string; text: ReactNode; confirm: string; run: () => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button" disabled={pending}>Cancel</AlertDialogCancel>
          <Button disabled={pending} onClick={() => start(async () => { await attempt(run); setOpen(false); })}>
            {pending ? "Saving…" : confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function WithdrawalButton({ studentId, semesterId, student, period, withdrawn }: { studentId: number; semesterId: number; student: string; period: string; withdrawn: boolean }) {
  return (
    <Confirm
      trigger={
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground">
          {withdrawn ? <Undo2 aria-hidden="true" /> : <UserMinus aria-hidden="true" />}
          {withdrawn ? "Remove withdrawal" : "Mark withdrawal"}
        </Button>
      }
      title={withdrawn ? "Remove the withdrawal?" : "Mark as withdrawal?"}
      text={withdrawn
        ? <><strong className="text-foreground">{student}</strong>&apos;s {period} goes back to the status worked out from the grades. If they are still Inactive, they get the status they had before the withdrawal back.</>
        : <><strong className="text-foreground">{student}</strong> stopped with the school in {period}. They will be set to Inactive (reactivate them on the Students screen when they come back). The semester stays listed for them, even after a batch change.</>}
      confirm={withdrawn ? "Remove withdrawal" : "Mark withdrawal"}
      run={() => withdrawalAction(studentId, semesterId, !withdrawn)}
    />
  );
}

const field = "h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

// Shown only once the student has the completed semesters the internship needs.
export function InternshipForm({ studentId, on, status }: { studentId: number; on: string | null; status: Progress }) {
  const [pending, start] = useTransition();
  const id = `internship-${studentId}`;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(() => attempt(() => internshipAction(studentId, fd)));
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-on`} className="text-xs text-muted-foreground">Date</Label>
        <Input id={`${id}-on`} name="internshipOn" type="date" defaultValue={on ?? ""} className="h-9" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-status`} className="text-xs text-muted-foreground">Status</Label>
        <select id={`${id}-status`} name="internshipStatus" defaultValue={status} className={field}>
          {INTERNSHIP_STATUSES.map((s) => <option key={s} value={s}>{PROGRESS[s]}</option>)}
        </select>
      </div>
      <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-auto min-h-8 whitespace-normal">{pending ? "Saving…" : "Save internship"}</Button>
    </form>
  );
}

export function GraduationButton({ studentId, student, graduated, blocker }: { studentId: number; student: string; graduated: boolean; blocker: string | null }) {
  if (graduated)
    return (
      <Confirm
        trigger={<Button type="button" size="sm" variant="outline" className="h-auto min-h-8 max-w-full whitespace-normal"><Undo2 aria-hidden="true" />Undo graduation</Button>}
        title="Undo the graduation?"
        text={<><strong className="text-foreground">{student}</strong> gets back the status they had before graduating.</>}
        confirm="Undo graduation"
        run={() => graduationAction(studentId, false)}
      />
    );
  return (
    <Confirm
      trigger={<Button type="button" size="sm" disabled={Boolean(blocker)} className="h-auto min-h-8 max-w-full whitespace-normal"><GraduationCap aria-hidden="true" />Mark as graduated</Button>}
      title="Mark as graduated?"
      text={<><strong className="text-foreground">{student}</strong>&apos;s status becomes Graduated. They leave current classes and keep a graduation badge on their record.</>}
      confirm="Mark as graduated"
      run={() => graduationAction(studentId, true)}
    />
  );
}
