"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { toast } from "sonner";
import { startNavigationProgress } from "@/app/NavigationProgress";
import { FormCard } from "@/components/form-card";
import { FieldError } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MEETING_NAME_MAX, type MeetingFormState } from "@/lib/class-work-shared";
import { registerWeekAction } from "../../../../actions";

// Registers a weekly meeting under the teacher's name, then opens it to type in its grades.
export function RegisterWeekForm({ semesterId, teacherId, subjectId, teacher, base }: { semesterId: number; teacherId: number; subjectId: number; teacher: string; base: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(async (prev: MeetingFormState & { meetingId?: number }, fd: FormData) => {
    const r = await registerWeekAction(semesterId, teacherId, subjectId, prev, fd);
    if (r.meetingId) {
      toast.success(r.message);
      startNavigationProgress();
      router.push(`${base}/${r.meetingId}`);
    }
    return r;
  }, {});
  const v = state.values ?? {};
  const e = state.errors ?? {};

  return (
    <form action={action}>
      <FormCard footer={<Button type="submit" size="lg" disabled={pending}>{pending ? "Registering…" : "Register week"}</Button>}>
        <FieldError message={e.form} />
        <p className="text-sm text-muted-foreground">The week is registered as {teacher}&apos;s, like one they registered themselves.</p>
        <div className="grid gap-6 sm:grid-cols-[2fr_1fr]">
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required maxLength={MEETING_NAME_MAX} defaultValue={v.name ?? ""} placeholder="e.g. Week #1" aria-invalid={Boolean(e.name)} />
            <FieldError message={e.name} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="heldOn">Date</Label>
            <Input id="heldOn" name="heldOn" type="date" required defaultValue={v.heldOn ?? ""} aria-invalid={Boolean(e.heldOn)} />
            <FieldError message={e.heldOn} />
          </div>
        </div>
      </FormCard>
    </form>
  );
}
