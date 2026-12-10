"use client";

import { Layers, Plus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SubjectMultiSelect } from "@/app/SubjectMultiSelect";
import { assignBatchAction, unassignBatchAction } from "./actions";

type Batch = { id: number; label: string; students: number };

// The batches graded in one subject of the semester: remove one (its grades are kept) or add another of the semester's batches.
export function SubjectBatchBinder({ semesterId, subjectId, subject, batches, boundIds }: {
  semesterId: number; subjectId: number; subject: string; batches: Batch[]; boundIds: number[];
}) {
  const [pending, start] = useTransition();
  const [round, setRound] = useState(0); // remounts the multi-select empty after an add
  const [confirm, setConfirm] = useState<Batch | null>(null);
  const bound = batches.filter((b) => boundIds.includes(b.id));
  const free = batches.filter((b) => !boundIds.includes(b.id));

  const add = (fd: FormData) => {
    const ids = fd.getAll("batchIds").map(Number);
    if (ids.length === 0) return void toast.error("Choose at least one batch.");
    start(async () => {
      const r = await assignBatchAction(semesterId, subjectId, ids);
      if (r.error) toast.error(r.error);
      else toast.success(ids.length === 1 ? "Batch added." : `Added ${ids.length} batches.`);
      setRound((n) => n + 1);
    });
  };
  const remove = (b: Batch) =>
    start(async () => {
      await unassignBatchAction(semesterId, subjectId, b.id);
      setConfirm(null);
      toast.success(`Removed the ${b.label}. Its students' grades are kept.`);
    });

  return (
    <div className="flex flex-col gap-4" aria-busy={pending}>
      {bound.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {bound.map((b) => (
            <li key={b.id} className="flex items-center gap-2 rounded-full bg-accent py-1.5 pr-1.5 pl-3 text-sm font-medium text-accent-foreground">
              <Layers className="size-4" aria-hidden="true" />
              {b.label}
              <span className="text-accent-foreground/70">({b.students})</span>
              <button
                type="button"
                disabled={pending}
                onClick={() => setConfirm(b)}
                aria-label={`Remove the ${b.label} from ${subject}`}
                className="grid size-6 place-items-center rounded-full outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {free.length > 0 ? (
        <form action={add} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <SubjectMultiSelect
              key={round}
              name="batchIds"
              label={`Batches to add to ${subject}`}
              options={free.map((b) => ({ id: b.id, name: `${b.label} (${b.students} student${b.students === 1 ? "" : "s"})` }))}
              placeholder="Type to search batches…"
            />
          </div>
          <Button type="submit" disabled={pending}>
            <Plus aria-hidden="true" />
            {pending ? "Saving…" : "Add batches"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Every batch of this semester is added.</p>
      )}

      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && !pending && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove batch?</AlertDialogTitle>
            <AlertDialogDescription>
              The students of the <strong className="text-foreground">{confirm?.label}</strong> will no longer be listed in
              <strong className="text-foreground">{subject}</strong> for its teachers. Their grades are kept and come back if
              you add the batch again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={pending}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={pending}
              onClick={() => confirm && remove(confirm)}
            >
              {pending ? "Removing…" : "Remove batch"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
