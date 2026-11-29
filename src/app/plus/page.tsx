import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getPlusStatus } from "@/lib/plus";
import { formatCents, PLUS_PRICE_CENTS, SERVICE_FEE_MIN_CENTS, SERVICE_FEE_RATE } from "@/lib/pricing";
import { joinDonePlus } from "@/app/plus/actions";
import { PlusMembershipActions } from "@/components/PlusMembershipActions";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Done Plus",
  description: "No service fee, priority matching and 5% credit back on every task, for $9.99 a month.",
};

const BENEFITS = [
  {
    title: "No service fee",
    body: `Skip the ${Math.round(SERVICE_FEE_RATE * 100)}% service fee (${formatCents(SERVICE_FEE_MIN_CENTS)} minimum) on every task.`,
  },
  { title: "Priority matching", body: "Your tasks go to the top of the list Doers see." },
  { title: "5% credit back", body: "Earn 5% of every task as credit, applied automatically to your next one." },
];

export default async function PlusPage({
  searchParams,
}: {
  searchParams: Promise<{ joined?: string; error?: string }>;
}) {
  const { joined, error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const status = user ? await getPlusStatus(supabase, user.id) : null;
  const m = status?.membership ?? null;
  const renewsOn = m?.current_period_end ? new Date(m.current_period_end).toLocaleDateString() : null;

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      {joined && !status?.isMember && (
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          Thanks for joining! Your membership turns on as soon as Stripe confirms the payment, usually
          within a minute. Refresh this page to see it.
        </div>
      )}
      {error && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          We couldn&apos;t start checkout just now. Please try again.
        </div>
      )}

      <h1 className="text-2xl font-semibold">Done Plus</h1>
      <p className="mt-1 text-neutral-600">
        {formatCents(PLUS_PRICE_CENTS)} a month. Cancel anytime.
      </p>

      <ul className="my-6 space-y-3">
        {BENEFITS.map((b) => (
          <li key={b.title} className="rounded-lg border border-neutral-200 bg-white p-4">
            <p className="font-medium text-neutral-900">{b.title}</p>
            <p className="text-sm text-neutral-600">{b.body}</p>
          </li>
        ))}
      </ul>

      {!user ? (
        <Link
          href="/sign-in?next=/plus"
          className="block w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-neutral-800"
        >
          Sign in to join
        </Link>
      ) : status?.isMember ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-neutral-200 bg-white p-4 text-sm">
            <div>
              <p className="text-neutral-500">Membership</p>
              <p className="font-medium">
                {m?.cancel_at_period_end ? `Active until ${renewsOn}` : `Active, renews ${renewsOn ?? "monthly"}`}
              </p>
            </div>
            <div>
              <p className="text-neutral-500">Credit balance</p>
              <p className="font-medium">{formatCents(status.creditBalanceCents)}</p>
            </div>
          </div>
          <PlusMembershipActions cancelAtPeriodEnd={!!m?.cancel_at_period_end} renewsOn={renewsOn} />
        </div>
      ) : (
        <div className="space-y-3">
          {status && status.creditBalanceCents > 0 && (
            <p className="text-sm text-neutral-600">
              You have {formatCents(status.creditBalanceCents)} in credit. It still applies to your next task.
            </p>
          )}
          <form action={joinDonePlus}>
            <button className="w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800">
              Join Done Plus for {formatCents(PLUS_PRICE_CENTS)}/month
            </button>
          </form>
          <p className="text-xs text-neutral-500">
            Billed monthly through Stripe. Your benefits start as soon as the first payment goes through.
          </p>
        </div>
      )}
    </div>
  );
}
