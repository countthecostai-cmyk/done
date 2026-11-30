"use client";

import { useActionState, useState, useTransition } from "react";
import { acceptOffer, counterBack, declineOffer, raiseOffer } from "@/app/tasks/offer-actions";
import { estimateServiceFeeCents, formatCents } from "@/lib/pricing";
import type { TaskOffer } from "@/lib/database.types";

/**
 * The customer's view of offers on their task: their own open offer (which
 * they can raise while waiting), each Doer's counter-offer with accept,
 * decline or counter-back, and the history of every round.
 */
export function TaskOffers({
  taskId,
  offerCents,
  offers,
  canNegotiate,
  canRaise,
  isPlusMember,
}: {
  taskId: string;
  offerCents: number;
  offers: TaskOffer[];
  /** Offer can still be raised: waiting for a Doer, or closed with nobody and not yet posted again. */
  canRaise: boolean;
  /** Task is still waiting for a Doer (matching, no Doer yet). */
  canNegotiate: boolean;
  isPlusMember: boolean;
}) {
  // Group by Doer: each Doer has one negotiation thread with the customer.
  const threads = new Map<string, TaskOffer[]>();
  for (const o of offers) {
    const list = threads.get(o.doer_id) ?? [];
    list.push(o);
    threads.set(o.doer_id, list);
  }

  return (
    <div className="mb-6 space-y-3 rounded-2xl border border-neutral-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Your offer</p>
        <p className="text-lg font-semibold">{formatCents(offerCents)}</p>
      </div>
      {canRaise && <RaiseOfferForm taskId={taskId} offerCents={offerCents} />}

      {threads.size === 0 ? (
        canNegotiate && (
          <p className="text-sm text-neutral-500">
            Doers can accept your offer or send a counter-offer. Counter-offers show up here.
          </p>
        )
      ) : (
        <div className="space-y-3 border-t border-neutral-100 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Counter-offers</p>
          {[...threads.entries()].map(([doerId, list]) => (
            <OfferThread
              key={doerId}
              taskId={taskId}
              doerId={doerId}
              offers={list}
              customerOfferCents={offerCents}
              canNegotiate={canNegotiate}
              isPlusMember={isPlusMember}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OfferThread({
  taskId,
  doerId,
  offers,
  customerOfferCents,
  canNegotiate,
  isPlusMember,
}: {
  taskId: string;
  doerId: string;
  offers: TaskOffer[];
  customerOfferCents: number;
  canNegotiate: boolean;
  isPlusMember: boolean;
}) {
  const first = offers[0];
  const pending = offers.find((o) => o.status === "pending");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const [showCounter, setShowCounter] = useState(false);

  const name = first.doer_name ?? "A Doer";
  const rating =
    first.doer_rating_count && first.doer_rating_count > 0 && first.doer_rating_avg
      ? `${Number(first.doer_rating_avg).toFixed(1)}★ (${first.doer_rating_count})`
      : "New Doer";

  function run(fn: () => Promise<{ error?: string }>) {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (res.error) setError(res.error);
    });
  }

  return (
    <div className="rounded-lg border border-neutral-200 p-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{name}</span>
        <span className="text-xs text-neutral-500">{rating}</span>
      </div>

      <ol className="mt-2 space-y-1">
        {offers.map((o) => (
          <li key={o.id} className="flex items-start justify-between gap-3 text-sm">
            <span className="text-neutral-600">
              {o.from_role === "doer" ? `${name} asked` : "You countered"}{" "}
              <span className="font-semibold text-neutral-900">{formatCents(o.amount_cents)}</span>
              {o.message ? <span className="block text-xs text-neutral-500">&ldquo;{o.message}&rdquo;</span> : null}
            </span>
            <span className="shrink-0 text-xs text-neutral-500">{STATUS_TEXT[o.status]}</span>
          </li>
        ))}
      </ol>

      {canNegotiate && pending && pending.from_role === "doer" && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-neutral-500">
            Accept and {name} is booked at {formatCents(pending.amount_cents)}
            {isPlusMember
              ? " (no service fee with Done Plus)."
              : ` plus a ${formatCents(estimateServiceFeeCents(pending.amount_cents, false))} service fee.`}{" "}
            You still pay only after the job is done.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => acceptOffer(taskId, pending.id))}
              className="rounded-lg bg-cobalt px-4 py-2 text-sm font-semibold text-white hover:bg-cobalt-dark disabled:opacity-50"
            >
              Accept {formatCents(pending.amount_cents)}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowCounter((v) => !v)}
              className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              Counter
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => declineOffer(taskId, pending.id))}
              className="rounded-lg px-4 py-2 text-sm font-medium text-neutral-500 hover:text-neutral-800 disabled:opacity-50"
            >
              Decline
            </button>
          </div>
          {showCounter && (
            <CounterBackForm
              taskId={taskId}
              doerId={doerId}
              min={customerOfferCents + 1}
              max={pending.amount_cents - 1}
              onDone={() => setShowCounter(false)}
            />
          )}
        </div>
      )}

      {canNegotiate && pending && pending.from_role === "customer" && (
        <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
          <span>Waiting for {name} to answer.</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => declineOffer(taskId, pending.id))}
            className="underline disabled:opacity-50"
          >
            Withdraw
          </button>
        </div>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}

const STATUS_TEXT: Record<TaskOffer["status"], string> = {
  pending: "Waiting",
  accepted: "Accepted",
  declined: "Declined",
  countered: "Countered",
  withdrawn: "Withdrawn",
  expired: "Closed",
};

function CounterBackForm({
  taskId,
  doerId,
  min,
  max,
  onDone,
}: {
  taskId: string;
  doerId: string;
  min: number;
  max: number;
  onDone: () => void;
}) {
  const action = async (prev: { error?: string; ok?: boolean } | undefined, formData: FormData) => {
    const res = await counterBack(taskId, doerId, prev, formData);
    if (res.ok) onDone();
    return res;
  };
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-2 rounded-lg bg-neutral-50 p-3">
      <label className="block text-xs font-medium text-neutral-700" htmlFor={`counter-${doerId}`}>
        Your counter (between {formatCents(min)} and {formatCents(max)})
      </label>
      <div className="flex gap-2">
        <span className="self-center text-neutral-500">$</span>
        <input
          id={`counter-${doerId}`}
          name="amount"
          inputMode="decimal"
          required
          className="w-28 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Sending…" : "Send counter"}
        </button>
      </div>
      <input
        name="message"
        maxLength={500}
        placeholder="Add a note (optional)"
        className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
      />
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}

function RaiseOfferForm({ taskId, offerCents }: { taskId: string; offerCents: number }) {
  const [open, setOpen] = useState(false);
  const action = async (prev: { error?: string; ok?: boolean } | undefined, formData: FormData) => {
    const res = await raiseOffer(taskId, prev, formData);
    if (res.ok) setOpen(false);
    return res;
  };
  const [state, formAction, pending] = useActionState(action, undefined);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-cobalt underline">
        Raise my offer
      </button>
    );
  }
  return (
    <form action={formAction} className="space-y-2 rounded-lg bg-neutral-50 p-3">
      <label className="block text-xs font-medium text-neutral-700" htmlFor="raise-amount">
        New offer (more than {formatCents(offerCents)})
      </label>
      <div className="flex gap-2">
        <span className="self-center text-neutral-500">$</span>
        <input
          id="raise-amount"
          name="amount"
          inputMode="decimal"
          required
          className="w-28 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : "Update offer"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-neutral-500 underline">
          Cancel
        </button>
      </div>
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
