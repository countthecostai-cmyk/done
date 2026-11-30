"use server";

import { createClient } from "@/lib/supabase/server";
import { dollarsToCents } from "@/lib/pricing";
import { revalidatePath } from "next/cache";

/**
 * Customer side of the offer flow (0018). Every rule lives in the database
 * functions (who may act, amount ranges, round limits); these actions only
 * pass the customer's choice through and return the function's own
 * plain-language error.
 */

type Result = { error?: string; ok?: boolean };

function rpcError(error: { message?: string } | null): string {
  return error?.message?.trim() || "Something went wrong. Please try again.";
}

export async function acceptOffer(taskId: string, offerId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_task_offer", { p_offer_id: offerId });
  if (error) return { error: rpcError(error) };
  revalidatePath(`/tasks/${taskId}`);
  return { ok: true };
}

export async function declineOffer(taskId: string, offerId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_task_offer", { p_offer_id: offerId });
  if (error) return { error: rpcError(error) };
  revalidatePath(`/tasks/${taskId}`);
  return { ok: true };
}

/** Answer a Doer's counter with a counter of the customer's own. */
export async function counterBack(
  taskId: string,
  doerId: string,
  _prev: Result | undefined,
  formData: FormData
): Promise<Result> {
  const cents = dollarsToCents(String(formData.get("amount") ?? ""));
  if (!Number.isFinite(cents)) return { error: "Enter an amount in dollars, like 45 or 45.50." };
  const message = String(formData.get("message") ?? "").trim() || null;
  const supabase = await createClient();
  const { error } = await supabase.rpc("make_task_offer", {
    p_task_id: taskId,
    p_amount_cents: cents,
    p_message: message,
    p_doer_id: doerId,
  });
  if (error) return { error: rpcError(error) };
  revalidatePath(`/tasks/${taskId}`);
  return { ok: true };
}

/** Raise the open offer while waiting for a Doer. */
export async function raiseOffer(taskId: string, _prev: Result | undefined, formData: FormData): Promise<Result> {
  const cents = dollarsToCents(String(formData.get("amount") ?? ""));
  if (!Number.isFinite(cents)) return { error: "Enter an amount in dollars, like 45 or 45.50." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("raise_task_offer", { p_task_id: taskId, p_amount_cents: cents });
  if (error) return { error: rpcError(error) };
  revalidatePath(`/tasks/${taskId}`);
  return { ok: true };
}
