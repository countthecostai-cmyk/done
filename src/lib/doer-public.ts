import { createServiceClient } from "@/lib/supabase/service";
import { isVerifiedDoer, type PublicDoer } from "@/components/trust/TrustBadges";

// doer_profiles is readable only by the Doer and admins (RLS). A requester
// still needs to see their own Doer's rating and badge, so these helpers
// read just those public fields with the service client, for one Doer id
// the caller has already shown belongs to the requester's task.

export async function getPublicDoer(
  doerId: string,
  fallbackName: string,
  avatarUrl: string | null
): Promise<PublicDoer> {
  const base: PublicDoer = {
    id: doerId,
    name: fallbackName,
    avatarUrl,
    ratingAvg: null,
    ratingCount: 0,
    verified: false,
  };
  try {
    const service = createServiceClient();
    const { data } = await service
      .from("doer_profiles")
      .select("rating_avg, rating_count, identity_verified, background_check_status")
      .eq("user_id", doerId)
      .maybeSingle();
    if (!data) return base;
    return {
      ...base,
      ratingAvg: data.rating_avg === null ? null : Number(data.rating_avg),
      ratingCount: data.rating_count ?? 0,
      verified: isVerifiedDoer(data),
    };
  } catch {
    return base; // no service key in this environment: show the name only
  }
}

/**
 * Approved Doers who have switched themselves to available. Doers have no
 * location yet, so this is a service-wide count, not a distance-based one.
 * Returns null when it can't be read, so the page can hide the line.
 */
export async function getAvailableDoerCount(): Promise<number | null> {
  try {
    const service = createServiceClient();
    const { count, error } = await service
      .from("doer_profiles")
      .select("user_id", { count: "exact", head: true })
      .eq("status", "approved")
      .eq("is_available", true);
    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}
