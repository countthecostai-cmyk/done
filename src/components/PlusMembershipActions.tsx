"use client";

import { useActionState } from "react";
import { cancelDonePlus, resumeDonePlus } from "@/app/plus/actions";

export function PlusMembershipActions({
  cancelAtPeriodEnd,
  renewsOn,
}: {
  cancelAtPeriodEnd: boolean;
  renewsOn: string | null;
}) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState requires this shape
  const toggle = async (_prevState: { error?: string } | undefined) =>
    cancelAtPeriodEnd ? resumeDonePlus() : cancelDonePlus();
  const [state, formAction, pending] = useActionState(toggle, undefined);

  return (
    <form action={formAction} className="space-y-2">
      <button
        type="submit"
        disabled={pending}
        className={
          cancelAtPeriodEnd
            ? "w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            : "w-full rounded-lg border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-500 hover:bg-neutral-50 disabled:opacity-50"
        }
      >
        {pending ? "Saving…" : cancelAtPeriodEnd ? "Keep my membership" : "Cancel membership"}
      </button>
      {!cancelAtPeriodEnd && (
        <p className="text-xs text-neutral-500">
          You keep your benefits until {renewsOn ?? "the end of this month"}. No partial refunds.
        </p>
      )}
      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
