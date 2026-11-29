"use server";

import { createClient } from "@/lib/supabase/server";
import { CUSTOMER_TERMS_VERSION } from "@/lib/legal-content";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

/**
 * Where to go after signing in or up. Only same-site paths are allowed
 * ("/request/new"), never "//evil.com" or a full URL.
 */
function safeNext(formData: FormData): string {
  const next = String(formData.get("next") ?? "");
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function signUp(formData: FormData): Promise<{ error?: string }> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const fullName = String(formData.get("full_name") ?? "").trim();
  if (formData.get("accept_terms") !== "on") {
    return { error: "Please agree to the Terms of Service to create an account." };
  }
  const userAgent = (await headers()).get("user-agent")?.slice(0, 500) ?? null;

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // The on_auth_user_legal trigger (0021) turns these into a stamped,
      // append-only legal_acceptances row for the new account.
      data: {
        full_name: fullName || null,
        accepted_terms_version: CUSTOMER_TERMS_VERSION,
        accepted_user_agent: userAgent,
      },
      emailRedirectTo:
        (process.env.NEXT_PUBLIC_SITE_URL ?? "") + "/auth/callback",
    },
  });
  if (error) return { error: error.message };

  redirect(safeNext(formData));
}

export async function signIn(formData: FormData): Promise<{ error?: string }> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.message };

  redirect(safeNext(formData));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
