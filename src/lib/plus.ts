import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/service";
import type { PlusMembership } from "@/lib/database.types";

/**
 * Done Plus — $9.99/month membership: no service fee, priority matching,
 * 5% credit back. Benefits are decided in the database (is_plus_member,
 * compute_service_fee_cents, award_plus_credit, apply_plus_credit in
 * supabase/migrations/0016_service_fee_done_plus.sql); this module is the
 * app-side glue to Stripe Billing.
 */

/** Tags every Stripe object Done creates for Plus, so the webhook can tell them apart from task payments. */
export const PLUS_METADATA_KIND = "done_plus";

/** Stripe statuses that carry benefits. Mirrors is_plus_member() in 0016. */
const BENEFIT_STATUSES = new Set(["active", "trialing"]);

export function membershipIsActive(m: Pick<PlusMembership, "status" | "current_period_end"> | null, now = new Date()): boolean {
  if (!m || !BENEFIT_STATUSES.has(m.status)) return false;
  return !m.current_period_end || new Date(m.current_period_end).getTime() > now.getTime();
}

export interface PlusStatus {
  membership: PlusMembership | null;
  isMember: boolean;
  creditBalanceCents: number;
}

/** Read with the member's own RLS-scoped client: they can only ever see their own row and ledger. */
export async function getPlusStatus(supabase: SupabaseClient, userId: string): Promise<PlusStatus> {
  const [{ data: membership }, { data: ledger }] = await Promise.all([
    supabase.from("plus_memberships").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("plus_credit_ledger").select("amount_cents").eq("user_id", userId),
  ]);
  const m = (membership as PlusMembership | null) ?? null;
  const balance = ((ledger as { amount_cents: number }[] | null) ?? []).reduce(
    (sum, row) => sum + row.amount_cents,
    0
  );
  return { membership: m, isMember: membershipIsActive(m), creditBalanceCents: Math.max(balance, 0) };
}

/** Period end lives on the subscription item in current Stripe API versions; older ones had it on the subscription. */
function periodEndIso(sub: Stripe.Subscription): string | null {
  const itemEnd = sub.items?.data?.[0]?.current_period_end;
  const legacyEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
  const seconds = itemEnd ?? legacyEnd;
  return typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null;
}

/**
 * Mirror a Stripe subscription onto plus_memberships (service role — the
 * only writer of that table). Called from the Stripe webhook and right after
 * a member cancels/resumes, so the page reflects the change immediately.
 * Returns false when the subscription isn't a Done Plus one.
 */
export async function syncPlusMembership(sub: Stripe.Subscription): Promise<boolean> {
  if (sub.metadata?.kind !== PLUS_METADATA_KIND) return false;
  const userId = sub.metadata?.user_id;
  if (!userId) {
    console.error(`Done Plus subscription ${sub.id} has no user_id metadata; skipping.`);
    return false;
  }
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null;

  const service = createServiceClient();

  // A late event for an OLD, ended subscription must never overwrite a
  // newer one that is still active (member cancelled, then rejoined).
  const { data: existing } = await service
    .from("plus_memberships")
    .select("stripe_subscription_id, status, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  if (
    existing &&
    existing.stripe_subscription_id &&
    existing.stripe_subscription_id !== sub.id &&
    membershipIsActive(existing as PlusMembership) &&
    !BENEFIT_STATUSES.has(sub.status)
  ) {
    return true;
  }

  const { error } = await service.from("plus_memberships").upsert(
    {
      user_id: userId,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      status: sub.status,
      current_period_end: periodEndIso(sub),
      cancel_at_period_end: !!sub.cancel_at_period_end,
    },
    { onConflict: "user_id" }
  );
  if (error) throw error;
  return true;
}
