import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * Shared plumbing for /api/mobile/* — the small JSON API the iPhone apps
 * call. Every route runs the SAME server action the website runs, with the
 * user's own Supabase token (see bearerClient in supabase/server.ts), so the
 * state machine, RLS, pricing and notifications stay in one place.
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
};

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: CORS });
}

export function preflight() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** Next's redirect()/notFound() throw errors tagged with a digest. */
function controlFlow(e: unknown): { redirect?: string; notFound?: boolean } | null {
  const digest = (e as { digest?: unknown } | null)?.digest;
  if (typeof digest !== "string") return null;
  if (digest.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
  if (digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404") || digest === "NEXT_NOT_FOUND") {
    return { notFound: true };
  }
  return null;
}

export type ActionResult = { ok: boolean; error?: string; redirect?: string; [k: string]: unknown };

/** Runs a server action and turns its return / redirect / throw into JSON. */
export async function runAction(fn: () => Promise<unknown>): Promise<ActionResult> {
  try {
    const out = (await fn()) as { error?: string } | void | undefined;
    if (out && typeof out === "object" && out.error) return { ok: false, error: out.error };
    return { ok: true, ...(out && typeof out === "object" ? out : {}) };
  } catch (e) {
    const flow = controlFlow(e);
    if (flow?.redirect) return { ok: true, redirect: flow.redirect };
    if (flow?.notFound) return { ok: false, error: "Not found." };
    const message = e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.";
    return { ok: false, error: message };
  }
}

/** Builds a FormData from a plain JSON object (arrays become repeated keys). */
export function toFormData(fields: Record<string, unknown> | undefined): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields ?? {})) {
    if (value == null) continue;
    if (Array.isArray(value)) value.forEach((v) => fd.append(key, String(v)));
    else fd.append(key, String(value));
  }
  return fd;
}

export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Saves (or moves) this phone's Expo push token to the signed-in user. */
export async function savePushToken(token: string, platform: string, app: string) {
  const { user } = await requireUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  if (!/^Expo(nent)?PushToken\[[^\]]+\]$/.test(token)) return { ok: false, error: "Bad push token." };
  // Service role: a phone's token moves to whoever signed in on it last,
  // which RLS alone can't express without letting users edit others' rows.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (createServiceClient() as any)
    .from("push_tokens")
    .upsert(
      { token, user_id: user.id, platform: platform === "android" ? "android" : "ios", app: app === "doer" ? "doer" : "done", updated_at: new Date().toISOString() },
      { onConflict: "token" }
    );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function removePushToken(token: string) {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: true };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any).from("push_tokens").delete().eq("token", token).eq("user_id", user.id);
  return { ok: true };
}

/**
 * In-app account deletion (App Store guideline 5.1.1(v)). Task, payment and
 * payout rows are kept for financial records (the schema restricts deleting
 * a profile that has tasks), so we strip the profile's personal details,
 * remove push tokens, and permanently disable the sign-in with a scrubbed
 * email. A user with no history at all is deleted outright.
 */
export async function deleteAccount() {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  const service = createServiceClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (service as any).from("push_tokens").delete().eq("user_id", user.id);

  const { count } = await service
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .or(`requester_id.eq.${user.id},doer_id.eq.${user.id}`);

  if ((count ?? 0) === 0) {
    const { error } = await service.auth.admin.deleteUser(user.id);
    if (!error) return { ok: true };
  }

  await service
    .from("profiles")
    .update({ full_name: null, phone: null, avatar_url: null })
    .eq("id", user.id);
  await service.from("doer_profiles").update({ bio: null, is_available: false }).eq("user_id", user.id);
  const { error } = await service.auth.admin.updateUserById(user.id, {
    email: `deleted+${user.id}@deleted.invalid`,
    ban_duration: "876000h",
    user_metadata: {},
  });
  if (error) return { ok: false, error: "Could not delete your account. Please contact support." };
  await supabase.auth.signOut().catch(() => {});
  return { ok: true };
}
