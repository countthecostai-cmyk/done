"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";
import { PLUS_PRICE_CENTS } from "@/lib/pricing";
import { getPlusStatus, PLUS_METADATA_KIND, syncPlusMembership } from "@/lib/plus";

/**
 * Start a Done Plus subscription through Stripe Checkout. Membership is only
 * granted once Stripe confirms it (webhook -> syncPlusMembership); nothing
 * here writes plus_memberships directly.
 *
 * Uses STRIPE_PLUS_PRICE_ID when it is set (a recurring Price made in the
 * Stripe dashboard); otherwise an inline $9.99/month price, so it works with
 * no Stripe setup beyond the secret key.
 */
export async function joinDonePlus(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in?next=/plus");

  const { isMember, membership } = await getPlusStatus(supabase, user.id);
  if (isMember) redirect("/plus");

  let checkoutUrl: string;
  try {
    const stripe = getStripe();
    const priceId = process.env.STRIPE_PLUS_PRICE_ID;
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [
        priceId
          ? { price: priceId, quantity: 1 }
          : {
              price_data: {
                currency: "usd",
                unit_amount: PLUS_PRICE_CENTS,
                recurring: { interval: "month" },
                product_data: {
                  name: "Done Plus",
                  description: "No service fee, priority matching and 5% credit back on every task.",
                },
              },
              quantity: 1,
            },
      ],
      // Reuse the Stripe customer from an earlier membership, if any.
      ...(membership?.stripe_customer_id
        ? { customer: membership.stripe_customer_id }
        : user.email
          ? { customer_email: user.email }
          : {}),
      client_reference_id: user.id,
      metadata: { kind: PLUS_METADATA_KIND, user_id: user.id },
      subscription_data: { metadata: { kind: PLUS_METADATA_KIND, user_id: user.id } },
      success_url: `${process.env.NEXT_PUBLIC_SITE_URL}/plus?joined=1`,
      cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL}/plus`,
    });
    if (!session.url) throw new Error("Stripe did not return a checkout URL");
    checkoutUrl = session.url;
  } catch (e) {
    console.error("Done Plus checkout failed:", e);
    redirect("/plus?error=1");
  }

  redirect(checkoutUrl);
}

/** Cancel at the end of the paid month: benefits stay until then, no partial refunds. */
export async function cancelDonePlus(): Promise<{ error?: string }> {
  return setCancelAtPeriodEnd(true);
}

/** Undo a pending cancellation before the month ends. */
export async function resumeDonePlus(): Promise<{ error?: string }> {
  return setCancelAtPeriodEnd(false);
}

async function setCancelAtPeriodEnd(cancel: boolean): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  // The subscription id is read from the member's OWN row (RLS), never from
  // client input, so nobody can cancel someone else's membership.
  const { membership } = await getPlusStatus(supabase, user.id);
  if (!membership?.stripe_subscription_id) return { error: "You don't have a Done Plus membership." };

  try {
    const stripe = getStripe();
    const sub = await stripe.subscriptions.update(membership.stripe_subscription_id, {
      cancel_at_period_end: cancel,
    });
    await syncPlusMembership(sub);
  } catch (e) {
    console.error("Done Plus update failed:", e);
    return { error: "We couldn't update your membership just now. Please try again." };
  }

  revalidatePath("/plus");
  return {};
}
