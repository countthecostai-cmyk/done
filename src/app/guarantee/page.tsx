import Link from "next/link";

export const metadata = {
  title: "The Done Guarantee",
  description:
    "Book and pay through Done and we've got your back: pay only when the job's done, and we make it right if it isn't.",
};

// Policy wording, not insurance. Keep it in step with the Terms of Service;
// the Terms control if they ever differ.
const COVERED = [
  {
    title: "Pay only when it's done",
    body: "You confirm the job is finished before you're charged. Your card stays with our payment processor, Stripe, and is never shared with the Doer.",
  },
  {
    title: "We make it right",
    body: "If a job you paid for through Done wasn't done as described, tell us within 72 hours of paying. We'll work with you to make it right: the Doer comes back to fix it, we send another Doer, or we refund what you paid for the job. Done decides each case.",
  },
  {
    title: "Real support",
    body: "Our support team helps with any job booked and paid through Done, from a no-show to a billing question.",
  },
  {
    title: "Ratings you can trust",
    body: "A Doer's rating and badges only count jobs paid through Done, so they reflect real, verified work.",
  },
];

const NOT_COVERED = [
  "Any job, or part of a job, paid outside Done: cash, Venmo, Cash App, Zelle, PayPal or any other way. No guarantee, no refund and no support for those jobs.",
  "Work agreed off the app, even with a Doer you met on Done.",
  "Damage to property, injury or loss. The Done Guarantee is a service promise, not insurance.",
];

export default function GuaranteePage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <p className="mb-2 text-sm font-medium text-green-700">The Done Guarantee</p>
      <h1 className="mb-3 text-3xl font-semibold">Book it and pay for it in Done. We&apos;ve got your back.</h1>
      <p className="mb-8 text-neutral-600">
        The guarantee covers every job you book and pay for in the Done app. That&apos;s the deal:
        stay on Done and you&apos;re protected from start to finish.
      </p>

      <h2 className="mb-3 text-lg font-medium">What&apos;s covered</h2>
      <ul className="mb-8 space-y-3">
        {COVERED.map((c) => (
          <li key={c.title} className="rounded-lg border border-neutral-200 bg-white p-4">
            <p className="font-medium">{c.title}</p>
            <p className="mt-1 text-sm text-neutral-600">{c.body}</p>
          </li>
        ))}
      </ul>

      <h2 className="mb-3 text-lg font-medium">What isn&apos;t</h2>
      <ul className="mb-8 list-disc space-y-2 pl-5 text-sm text-neutral-700">
        {NOT_COVERED.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>

      <h2 className="mb-3 text-lg font-medium">Why chat hides phone numbers</h2>
      <p className="mb-8 text-sm text-neutral-600">
        To keep everyone covered, Done chat hides phone numbers, emails and payment app handles.
        Everything you need for the job, from directions to updates, can happen right in the chat.
      </p>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/request/new"
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Book a task
        </Link>
        <Link href="/support/new" className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50">
          Contact support
        </Link>
      </div>

      <p className="mt-8 text-xs text-neutral-500">
        This page sums up our policy in plain words. The Done Terms of Service control if anything
        here differs.
      </p>
    </div>
  );
}
