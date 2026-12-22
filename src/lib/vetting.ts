import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Doer vetting (0019). The Doer app starts the Stripe Identity session; this
 * keeps doer_profiles in step with it from the Stripe webhook. The same logic
 * lives in the Doer app's src/lib/vetting.ts for the return-from-Stripe page;
 * change both together.
 */
export type IdentityStatus = "not_started" | "processing" | "requires_input" | "verified" | "canceled";

export function identityStatusFromSession(status: Stripe.Identity.VerificationSession.Status): IdentityStatus {
  switch (status) {
    case "verified":
      return "verified";
    case "processing":
      return "processing";
    case "canceled":
      return "canceled";
    default:
      return "requires_input";
  }
}

export async function syncIdentitySession(
  supabase: SupabaseClient,
  session: Stripe.Identity.VerificationSession
): Promise<void> {
  const userId = session.metadata?.user_id;
  if (!userId || session.metadata?.kind !== "doer_identity") return;

  const status = identityStatusFromSession(session.status);
  const patch: Record<string, unknown> = { identity_status: status };
  if (status === "verified") {
    patch.identity_verified = true;
    patch.identity_verified_at = new Date().toISOString();
  }

  // Only the Doer's current session may move their status (an older,
  // abandoned session must not overwrite a newer one), and a pass is final.
  const { error } = await supabase
    .from("doer_profiles")
    .update(patch)
    .eq("user_id", userId)
    .eq("identity_session_id", session.id)
    .neq("identity_status", "verified");
  if (error) console.error("Identity status sync failed:", error.message);
}
