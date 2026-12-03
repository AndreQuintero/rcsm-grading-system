"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { FormCard } from "@/components/form-card";
import { FieldError } from "@/components/form-message";
import { useSavedRedirect } from "@/components/use-saved-redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateSubject } from "../actions";
import { CREDIT_MAX } from "@/lib/subject-shared";
import { createSubjects, type SubjectFormState } from "./actions";

type Row = { id: number; value: string; credit: string };

// Without subjectId it registers many subjects; with it, it edits that single subject.
// Each row has a name and an optional credit (whole hours).
export function SubjectForm({ subjectId, initialName = "", initialCredit = null }: { subjectId?: number; initialName?: string; initialCredit?: number | null }) {
  const [rows, setRows] = useState<Row[]>([{ id: 0, value: initialName, credit: initialCredit === null ? "" : String(initialCredit) }]);
  const nextId = useRef(1);
  const [result, setResult] = useState<SubjectFormState>({});
  const [pending, startTransition] = useTransition();
  const editing = subjectId !== undefined;
  const saved = useSavedRedirect("/subjects");

  const addRow = () => {
    const id = nextId.current++;
    setRows((rs) => [...rs, { id, value: "", credit: "" }]);
  };
  const removeRow = (id: number) => setRows((rs) => rs.filter((r) => r.id !== id));
  const editRow = (id: number, change: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...change } : r)));

  const submit = () =>
    startTransition(async () => {
      const r = editing
        ? await updateSubject(subjectId, rows[0].value, rows[0].credit)
        : await createSubjects(rows.map((row) => ({ name: row.value, credit: row.credit })));
      // on error the inputs stay as typed so nothing is lost
      if (r.errors) setResult(r);
      else saved(r.message);
    });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <FormCard
        footer={
          <>
            <Button type="submit" size="lg" disabled={pending}>
              {editing
                ? pending ? "Saving…" : "Save changes"
                : pending ? "Registering…" : "Register subjects"}
            </Button>
            <FieldError message={result.errors} />
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <div className="flex gap-2 text-sm font-medium max-sm:hidden" aria-hidden="true">
            <span className="flex-1">{editing ? "Subject name" : "Subject names"}</span>
            <span className={editing ? "w-36" : "mr-12 w-36"}>Credit (hours)</span>
          </div>
          <Label htmlFor="subject-0" className="sm:sr-only">{editing ? "Subject name" : "Subject names"}</Label>
          <ul className="flex flex-col gap-3 sm:gap-2">
            {rows.map((row, i) => (
              <li className="flex flex-wrap gap-2 sm:flex-nowrap" key={row.id}>
                <Input
                  id={i === 0 ? "subject-0" : undefined}
                  aria-label={`Subject ${i + 1}`}
                  placeholder="Subject name"
                  className="min-w-0 flex-1 max-sm:basis-full"
                  value={row.value}
                  onChange={(e) => editRow(row.id, { value: e.target.value })}
                />
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={CREDIT_MAX}
                  step={1}
                  aria-label={`Subject ${i + 1} credit in hours (optional)`}
                  placeholder="Hours (optional)"
                  className="w-36 max-sm:flex-1"
                  value={row.credit}
                  onChange={(e) => editRow(row.id, { credit: e.target.value })}
                />
                {!editing && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-lg"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Remove subject ${i + 1}`}
                    onClick={() => removeRow(row.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
        {!editing && (
          <Button type="button" variant="outline" className="self-start" onClick={addRow}>
            <Plus aria-hidden="true" />
            Add subject
          </Button>
        )}
      </FormCard>
    </form>
  );
}
