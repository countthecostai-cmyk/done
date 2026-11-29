"use client";

import { useActionState, useState } from "react";
import { proposeScopeChange, respondScopeChange, type LegalActionState } from "@/app/legal/actions";
import type { TaskScopeChange } from "@/lib/legal";

/**
 * Change requests on an accepted task. Either side proposes; the other side
 * must accept in the app before the agreed task changes.
 */
export function ScopeChanges({
  taskId,
  changes,
  currentUserId,
  canPropose,
  otherPartyName,
}: {
  taskId: string;
  changes: TaskScopeChange[];
  currentUserId: string;
  canPropose: boolean;
  otherPartyName: string;
}) {
  const pending = changes.find((c) => c.status === "pending");
  const past = changes.filter((c) => c.status !== "pending");
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-4" aria-labelledby="scope-changes-heading">
      <h2 id="scope-changes-heading" className="text-sm font-semibold text-neutral-900">
        Change requests
      </h2>

      {pending ? (
        <PendingChange taskId={taskId} change={pending} mine={pending.proposed_by === currentUserId} otherPartyName={otherPartyName} />
      ) : canPropose ? (
        open ? (
          <ProposeForm taskId={taskId} onDone={() => setOpen(false)} otherPartyName={otherPartyName} />
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-3 w-full rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
          >
            Request a change
          </button>
        )
      ) : (
        <p className="mt-2 text-xs text-neutral-500">Changes can be requested while the task is in progress.</p>
      )}

      {past.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-neutral-100 pt-3">
          {past.map((c) => (
            <li key={c.id} className="text-xs text-neutral-600">
              <span className="font-medium capitalize text-neutral-800">{c.status}</span> ·{" "}
              {new Date(c.created_at).toLocaleString()} · <span className="whitespace-pre-wrap">{c.new_description}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ProposeForm({ taskId, onDone, otherPartyName }: { taskId: string; onDone: () => void; otherPartyName: string }) {
  const [state, formAction, pending] = useActionState<LegalActionState, FormData>(
    async (prev, fd) => {
      const result = await proposeScopeChange(taskId, prev, fd);
      if (result?.ok) onDone();
      return result;
    },
    undefined
  );
  return (
    <form action={formAction} className="mt-3 space-y-3">
      <label className="block text-sm text-neutral-800">
        New task description
        <textarea
          name="new_description"
          required
          minLength={3}
          maxLength={2000}
          rows={4}
          className="mt-1 block w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          placeholder="Describe the whole task as it should be now"
        />
      </label>
      <label className="block text-sm text-neutral-800">
        Why (optional)
        <input name="reason" maxLength={500} className="mt-1 block w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm" />
      </label>
      <label className="flex items-start gap-2 text-xs text-neutral-700">
        <input type="checkbox" name="agree" required className="mt-0.5" />
        <span>
          I agree to this new scope. It replaces the agreed task only if {otherPartyName} accepts it. The price doesn&apos;t
          change; arrange any price change through support.
        </span>
      </label>
      {state?.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="flex-1 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Sending…" : "Send request"}
        </button>
        <button type="button" onClick={onDone} className="rounded-lg border border-neutral-300 px-4 py-2 text-sm text-neutral-700">
          Cancel
        </button>
      </div>
    </form>
  );
}

function PendingChange({
  taskId,
  change,
  mine,
  otherPartyName,
}: {
  taskId: string;
  change: TaskScopeChange;
  mine: boolean;
  otherPartyName: string;
}) {
  const [acceptState, acceptAction, accepting] = useActionState<LegalActionState, FormData>(
    respondScopeChange.bind(null, taskId, change.id, true),
    undefined
  );
  const [declineState, declineAction, declining] = useActionState<LegalActionState, FormData>(
    respondScopeChange.bind(null, taskId, change.id, false),
    undefined
  );
  const error = acceptState?.error ?? declineState?.error;

  return (
    <div className="mt-3 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm">
      <p className="font-medium text-blue-900">
        {mine ? `Waiting for ${otherPartyName} to answer your change request` : `${otherPartyName} asked to change the task`}
      </p>
      <p className="mt-1 whitespace-pre-wrap text-blue-900">{change.new_description}</p>
      {change.reason && <p className="mt-1 text-xs text-blue-800">Why: {change.reason}</p>}
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
      <div className="mt-3 flex gap-2">
        {mine ? (
          <form action={declineAction}>
            <button disabled={declining} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800">
              Withdraw
            </button>
          </form>
        ) : (
          <>
            <form action={acceptAction} className="flex-1">
              <button disabled={accepting} className="w-full rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">
                {accepting ? "Saving…" : "Accept change"}
              </button>
            </form>
            <form action={declineAction}>
              <button disabled={declining} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800">
                Decline
              </button>
            </form>
          </>
        )}
      </div>
      {!mine && (
        <p className="mt-2 text-xs text-blue-800">Accepting replaces the agreed task with this description for both of you.</p>
      )}
    </div>
  );
}
