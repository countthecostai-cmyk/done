"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { legalErrorMessage, REPORT_CATEGORIES, type ReportCategory } from "@/lib/legal";

/**
 * Agreements, scope change requests and incident reports. The database
 * (migration 0017) is the real gate for every rule here — it stamps the
 * version and time, checks who may do what, and keeps the records
 * append-only. These actions only collect input and show friendly errors.
 */

export type LegalActionState = { error?: string; ok?: boolean } | undefined;

async function userAgent(): Promise<string | null> {
  const h = await headers();
  return h.get("user-agent")?.slice(0, 500) ?? null;
}

/** Records acceptance of the current Terms or Doer Agreement (for existing users after an update). */
export async function acceptAgreement(
  document: "customer_terms" | "doer_agreement",
  redirectPath: string,
  _prev: LegalActionState,
  formData: FormData
): Promise<LegalActionState> {
  if (formData.get("agree") !== "on") {
    return { error: "Tick the box to agree before continuing." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  const h = await headers();
  const { error } = await supabase.from("legal_acceptances").insert({
    user_id: user.id,
    document,
    // The database overwrites version and accepted_at with the current values.
    version: "current",
    context: "reaccept",
    user_agent: await userAgent(),
    ip_address: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });
  if (error) {
    console.error("acceptAgreement:", error.message);
    return { error: "We couldn't save that. Please try again." };
  }
  revalidatePath(redirectPath);
  return { ok: true };
}

/** Either party asks to change what was agreed. Nothing changes until the other side accepts. */
export async function proposeScopeChange(
  taskId: string,
  _prev: LegalActionState,
  formData: FormData
): Promise<LegalActionState> {
  const newDescription = String(formData.get("new_description") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (newDescription.length < 3) return { error: "Describe the change." };
  if (newDescription.length > 2000) return { error: "Keep the description under 2,000 characters." };
  if (reason.length > 500) return { error: "Keep the reason under 500 characters." };
  if (formData.get("agree") !== "on") {
    return { error: "Tick the box to confirm you agree to the new scope." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("propose_scope_change", {
    p_task_id: taskId,
    p_new_description: newDescription,
    p_reason: reason || null,
    p_user_agent: await userAgent(),
  });
  if (error) return { error: legalErrorMessage(error) };
  revalidatePath(`/tasks/${taskId}`);
  return { ok: true };
}

/** The other party accepts or declines; the person who sent it can withdraw (accept = false). */
export async function respondScopeChange(
  taskId: string,
  changeId: string,
  accept: boolean,
  _prev: LegalActionState,
  _formData: FormData
): Promise<LegalActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_scope_change", {
    p_change_id: changeId,
    p_accept: accept,
    p_user_agent: await userAgent(),
  });
  if (error) return { error: legalErrorMessage(error) };
  revalidatePath(`/tasks/${taskId}`);
  return { ok: true };
}

/** Report a safety problem or out-of-scope request. Goes to the Done team. */
export async function reportIncident(
  taskId: string | null,
  _prev: LegalActionState,
  formData: FormData
): Promise<LegalActionState> {
  const category = String(formData.get("category") ?? "") as ReportCategory;
  const description = String(formData.get("description") ?? "").trim();
  if (!(category in REPORT_CATEGORIES)) return { error: "Pick what happened." };
  if (description.length < 10) return { error: "Tell us a little more (at least 10 characters)." };
  if (description.length > 4000) return { error: "Keep it under 4,000 characters." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  const { error } = await supabase.from("incident_reports").insert({
    task_id: taskId,
    reporter_id: user.id,
    category,
    description,
  });
  if (error) {
    console.error("reportIncident:", error.message);
    return { error: "We couldn't send your report. Please try again, or contact support." };
  }
  return { ok: true };
}
