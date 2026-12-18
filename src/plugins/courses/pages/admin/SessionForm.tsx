"use client";

import { useState } from "react";
import ActionForm, { inputClass } from "@/components/admin/ActionForm";
import { addSessions } from "./actions";

/** A date and a time, or every week until a date for a weekly class */
export default function SessionForm({ courseId, weeklyDefault }: { courseId: number; weeklyDefault: boolean }) {
  const [weekly, setWeekly] = useState(weeklyDefault);
  return (
    <ActionForm action={addSessions} submit={weekly ? "Legg til ukene" : "Legg til"} className="space-y-3">
      <input type="hidden" name="courseId" value={courseId} />
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{weekly ? "Første dato" : "Dato"}</span>
          <input type="date" name="date" required className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Fra</span>
          <input name="start" required placeholder="18:00" className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Til</span>
          <input name="end" required placeholder="21:00" className={inputClass} />
        </label>
        {weekly && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Siste dato</span>
            <input type="date" name="until" required className={inputClass} />
          </label>
        )}
      </div>
      <label className="flex items-center gap-2.5 text-sm">
        <input type="checkbox" name="weekly" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
        Samme tid hver uke
      </label>
    </ActionForm>
  );
}
