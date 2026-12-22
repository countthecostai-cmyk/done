"use client";

import { useActionState, useState } from "react";
import { reportIncident, type LegalActionState } from "@/app/legal/actions";
import { REPORT_CATEGORIES } from "@/lib/legal";

/** "Report a problem" — goes to the Done team, not the other person. */
export function ReportIncidentForm({ taskId }: { taskId: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<LegalActionState, FormData>(
    reportIncident.bind(null, taskId),
    undefined
  );

  if (state?.ok) {
    return (
      <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800" role="status">
        Thanks. Your report went to the Done team, and we&apos;ll follow up. If anyone is in danger, call 911 first.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
      >
        Report a problem
      </button>
    );
  }

  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-red-200 bg-white p-4">
      <p className="text-sm font-semibold text-neutral-900">Report a problem</p>
      <p className="text-xs text-neutral-600">
        If anyone is in danger, call 911 first. This goes to the Done team, not the other person.
      </p>
      <label className="block text-sm text-neutral-800">
        What happened?
        <select name="category" required defaultValue="" className="mt-1 block w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm">
          <option value="" disabled>
            Choose one
          </option>
          {Object.entries(REPORT_CATEGORIES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm text-neutral-800">
        Details
        <textarea
          name="description"
          required
          minLength={10}
          maxLength={4000}
          rows={4}
          className="mt-1 block w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
      </label>
      {state?.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
          {pending ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-neutral-300 px-4 py-2 text-sm text-neutral-700">
          Cancel
        </button>
      </div>
    </form>
  );
}
