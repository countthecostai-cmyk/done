import { Platform } from "react-native";
import { IS_DOER } from "./env";
import { DEMO, supabase } from "./supabase";

/**
 * Done's Terms of Service and Doer Agreement (migration 0021 in the website
 * repo). Keep these versions identical to legal-content.ts on the websites:
 * the database only counts an acceptance of the current version.
 */
export const CUSTOMER_TERMS_VERSION = "2026-11-29";
export const DOER_AGREEMENT_VERSION = "2026-11-29";

/** The agreements live on the websites (both serve /terms and /doer-agreement). */
export const TERMS_URL = "https://done-tau-roan.vercel.app/terms";
export const DOER_AGREEMENT_URL = "https://doer-virid.vercel.app/doer-agreement";

export type AgreementDoc = "customer_terms" | "doer_agreement";

/** The documents this app needs: Done needs the Terms, Doer needs both. */
export const REQUIRED_DOCS: AgreementDoc[] = IS_DOER ? ["customer_terms", "doer_agreement"] : ["customer_terms"];

export const PROHIBITED_SUMMARY =
  "Not allowed on Done: anything illegal; licensed trade work (electrical, plumbing, HVAC, gas, roofing, pest control); ladders above one story, tree cutting or heavy machinery; hazardous materials or weapons; driving people or the Customer's vehicle; caring for children, elderly or disabled adults, or medical care; alcohol, tobacco, cannabis, prescription drugs; anything sexual; handling cash or financial accounts; security, debt collection or evictions; tracking or recording people; property the Customer can't authorize; dangerous animals; someone's schoolwork or tests.";

export function userAgent(): string | null {
  if (Platform.OS === "web" && typeof navigator !== "undefined") return navigator.userAgent.slice(0, 500);
  return `${Platform.OS} app`;
}

/** Metadata the sign-up passes so the database records the agreement when the account is made. */
export function signupAgreementMetadata(): Record<string, string | null> {
  return {
    accepted_terms_version: CUSTOMER_TERMS_VERSION,
    ...(IS_DOER ? { accepted_doer_agreement_version: DOER_AGREEMENT_VERSION } : {}),
    accepted_user_agent: userAgent(),
  };
}

/**
 * Which required documents this user still has to accept (current version).
 * If the check itself fails (offline, or the agreements aren't live yet) it
 * returns none, so the app never locks someone out by mistake; the database
 * still refuses posting or accepting without an agreement.
 */
export async function missingAgreements(userId: string): Promise<AgreementDoc[]> {
  if (DEMO) return [];
  let data: { document: string; version: string }[] | null = null;
  try {
    const res = await supabase()
      .from("legal_acceptances")
      .select("document, version")
      .eq("user_id", userId)
      .in("document", REQUIRED_DOCS);
    if (res.error) return [];
    data = res.data as { document: string; version: string }[] | null;
  } catch {
    return [];
  }
  const have = new Set(
    (data ?? [])
      .filter(
        (r) =>
          (r.document === "customer_terms" && r.version === CUSTOMER_TERMS_VERSION) ||
          (r.document === "doer_agreement" && r.version === DOER_AGREEMENT_VERSION)
      )
      .map((r) => r.document)
  );
  return REQUIRED_DOCS.filter((d) => !have.has(d));
}

/** Records the user's "I agree" to each document (the database stamps the version and time). */
export async function acceptAgreements(userId: string, docs: AgreementDoc[]): Promise<string | null> {
  if (DEMO) return null;
  const ua = userAgent();
  const { error } = await supabase()
    .from("legal_acceptances")
    .insert(docs.map((document) => ({ user_id: userId, document, version: "current", context: "reaccept", user_agent: ua })));
  return error ? "We couldn't save that. Please try again." : null;
}

/**
 * Has this Doer confirmed the task's current details? They confirm once per
 * task (any price) before the Accept and Counter buttons show; the database
 * checks it on every accept and counter-offer (migration 0021).
 */
export async function hasScopeAck(taskId: string): Promise<boolean> {
  if (DEMO) return true;
  try {
    const { data, error } = await supabase().rpc("has_task_scope_ack", { p_task_id: taskId });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** Records the Doer's confirmation of this task's exact details. Returns an error to show, or null. */
export async function confirmScope(taskId: string): Promise<string | null> {
  if (DEMO) return null;
  try {
    const { error } = await supabase().rpc("record_task_scope_acceptance", {
      p_task_id: taskId,
      p_context: "task_accept",
      p_user_agent: userAgent(),
    });
    if (!error) return null;
    const msg = error.message ?? "";
    return msg ? msg.charAt(0).toUpperCase() + msg.slice(1) + (msg.endsWith(".") ? "" : ".") : "We couldn't save that. Please try again.";
  } catch {
    return "We couldn't reach Done. Check your connection and try again.";
  }
}
