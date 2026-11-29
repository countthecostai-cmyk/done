import type { SupabaseClient } from "@supabase/supabase-js";
import { CUSTOMER_TERMS_VERSION, DOER_AGREEMENT_VERSION } from "@/lib/legal-content";

/**
 * Agreements, the Agreed Scope, change requests and incident reports
 * (supabase/migrations/0021_legal_scope_reports.sql). The database enforces
 * every rule here; these helpers only shape the UI. Keep identical in done,
 * doer and doneadmin.
 */

export type LegalDocumentKind = "customer_terms" | "doer_agreement" | "task_scope";
export type LegalContext =
  | "signup"
  | "reaccept"
  | "task_post"
  | "task_accept"
  | "scope_change_proposed"
  | "scope_change_accepted";

export interface LegalAcceptance {
  id: string;
  user_id: string | null;
  document: LegalDocumentKind;
  version: string;
  context: LegalContext;
  task_id: string | null;
  scope_hash: string | null;
  scope_snapshot: AgreedScope | null;
  ip_address: string | null;
  user_agent: string | null;
  accepted_at: string;
}

/** tasks.agreed_scope — the frozen record of what both sides agreed to. */
export interface AgreedScope {
  title: string;
  task_type: string | null;
  description: string;
  address: string;
  zip_code: string | null;
  quantity: number | null;
  unit_label: string | null;
  addons: string[];
  price_cents: number;
  doer_payout_cents: number;
  currency: string;
  scheduled_at: string | null;
}

export type ScopeChangeStatus = "pending" | "accepted" | "declined" | "withdrawn";

export interface TaskScopeChange {
  id: string;
  task_id: string;
  proposed_by: string | null;
  proposer_role: "requester" | "doer";
  new_description: string;
  reason: string | null;
  status: ScopeChangeStatus;
  from_scope_version: number;
  responded_by: string | null;
  responded_at: string | null;
  created_at: string;
}

export const REPORT_CATEGORIES = {
  out_of_scope: "Work outside what was agreed",
  safety: "Safety concern",
  injury: "Someone got hurt",
  property_damage: "Property damage",
  theft: "Something went missing",
  harassment: "Harassment or threats",
  prohibited_task: "A prohibited task",
  off_platform_payment: "Asked to pay or be paid outside Done",
  other: "Something else",
} as const;
export type ReportCategory = keyof typeof REPORT_CATEGORIES;
export type ReportStatus = "open" | "reviewing" | "resolved";

export interface IncidentReport {
  id: string;
  task_id: string | null;
  reporter_id: string | null;
  reporter_role: "requester" | "doer" | "other";
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  admin_note: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export const DOCUMENT_LABELS: Record<LegalDocumentKind, string> = {
  customer_terms: "Terms of Service",
  doer_agreement: "Doer Agreement",
  task_scope: "Task scope",
};

export const CONTEXT_LABELS: Record<LegalContext, string> = {
  signup: "Sign-up",
  reaccept: "Accepted new version",
  task_post: "Posted task",
  task_accept: "Accepted task",
  scope_change_proposed: "Requested change",
  scope_change_accepted: "Accepted change",
};

/** Statuses where a change request can be sent (mirrors scope_change_open_statuses()). */
export const SCOPE_CHANGE_OPEN_STATUSES = ["accepted", "scheduled", "en_route", "arrived", "in_progress"] as const;

export function currentVersion(document: "customer_terms" | "doer_agreement"): string {
  return document === "customer_terms" ? CUSTOMER_TERMS_VERSION : DOER_AGREEMENT_VERSION;
}

/** Has this user accepted the current version of a document? Mirrors has_current_acceptance(). */
export async function hasCurrentAcceptance(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  userId: string,
  document: "customer_terms" | "doer_agreement"
): Promise<boolean> {
  const { data } = await supabase
    .from("legal_acceptances")
    .select("id")
    .eq("user_id", userId)
    .eq("document", document)
    .eq("version", currentVersion(document))
    .limit(1);
  return (data?.length ?? 0) > 0;
}

/** Turns the database's legal-rule errors (0021 hints) into plain words. */
export function legalErrorMessage(error: { message?: string; hint?: string | null } | null | undefined): string {
  switch (error?.hint) {
    case "terms_required":
      return "Please accept the current Terms of Service first.";
    case "doer_agreement_required":
      return error?.message || "The current Doer Agreement has to be accepted first.";
    case "scope_ack_required":
      return "Please confirm the task details first. If the task just changed, review it again.";
    case "doer_scope_ack_required":
      return "This Doer hasn't confirmed the task as it is now. Ask them to review it again.";
    case "use_change_request":
      return "This task was already accepted. Send a change request to change it.";
  }
  const msg = error?.message ?? "";
  // RPC errors from 0021 are written for people; pass them through, capitalised.
  if (/^(sign in|accept the|only |this |the |there is|changes can|task not found)/i.test(msg)) {
    return msg.charAt(0).toUpperCase() + msg.slice(1) + (msg.endsWith(".") ? "" : ".");
  }
  return "Something went wrong. Please try again.";
}
