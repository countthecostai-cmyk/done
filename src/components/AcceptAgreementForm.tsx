"use client";

import Link from "next/link";
import { useActionState } from "react";
import { acceptAgreement, type LegalActionState } from "@/app/legal/actions";

/** Shown to existing users when the Terms or Doer Agreement has a new version. */
export function AcceptAgreementForm({
  document,
  redirectPath,
}: {
  document: "customer_terms" | "doer_agreement";
  redirectPath: string;
}) {
  const [state, formAction, pending] = useActionState<LegalActionState, FormData>(
    acceptAgreement.bind(null, document, redirectPath),
    undefined
  );
  const isTerms = document === "customer_terms";
  const href = isTerms ? "/terms" : "/doer-agreement";
  const name = isTerms ? "Terms of Service" : "Doer Independent Contractor Agreement";

  return (
    <form action={formAction} className="mx-auto max-w-md space-y-4 rounded-lg border border-neutral-200 bg-white p-6">
      <h1 className="text-lg font-semibold text-neutral-900">Please review our {isTerms ? "Terms" : "Doer Agreement"}</h1>
      <p className="text-sm text-neutral-700">
        Before you continue, read and accept the current{" "}
        <Link href={href} target="_blank" className="underline">
          {name}
        </Link>
        . {isTerms
          ? "It explains that Done is a marketplace, that Doers are independent, and that only the task you both agree to is covered."
          : "It explains that you work as an independent contractor and may only do the task the Customer agreed to."}
      </p>
      <label className="flex items-start gap-2 text-sm text-neutral-800">
        <input type="checkbox" name="agree" required className="mt-1" />
        <span>I have read and agree to the {name}.</span>
      </label>
      {state?.error && <p className="text-sm text-red-600" role="alert">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Saving…" : "I agree"}
      </button>
    </form>
  );
}
