"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { transitionTask } from "@/lib/task-transitions";
import { isZipInServiceArea } from "@/lib/service-area";
import { notify } from "@/lib/notify";
import { REBOOK_OFFER_HOURS } from "@/lib/doer-tier";
import type { ServiceArea, Task } from "@/lib/database.types";
import { redirect } from "next/navigation";

const PAID_STATUSES = ["succeeded", "partially_refunded"];

/**
 * One-tap rebook: posts a copy of a past job (same task type, address,
 * quantity, add-ons and notes) and offers it to the same Doer first.
 *
 * Only for a Doer the customer has already paid through Done. The database
 * enforces that (tasks_check_rebook, 0017), stamps the exclusive offer
 * window, and prices the lower repeat service fee. After the window the task
 * opens to every Doer, so the customer is never stuck.
 */
export async function rebookTask(originalTaskId: string): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/sign-in?next=/tasks/${originalTaskId}`);

  const fail = (reason: string): never =>
    redirect(`/tasks/${originalTaskId}?rebook_error=${encodeURIComponent(reason)}`);

  const { data: originalData } = await supabase
    .from("tasks")
    .select("*, task_types(id, name, active)")
    .eq("id", originalTaskId)
    .eq("requester_id", user.id)
    .maybeSingle();
  const original = originalData as (Task & { task_types: { id: string; name: string; active: boolean } | null }) | null;
  if (!original || !original.doer_id) fail("not_found");

  const { data: payment } = await supabase
    .from("payments")
    .select("status")
    .eq("task_id", originalTaskId)
    .maybeSingle();
  if (!payment || !PAID_STATUSES.includes(payment.status as string)) fail("not_paid");

  if (!original!.task_types?.active) fail("type_unavailable");

  const { data: activeServiceAreas } = await supabase.from("service_areas").select("zip_codes").eq("active", true);
  const areas = (activeServiceAreas as Pick<ServiceArea, "zip_codes">[] | null) ?? [];
  if (original!.zip_code && !isZipInServiceArea(original!.zip_code, areas)) fail("out_of_area");

  // Keep only add-ons that are still offered for this task type.
  let addonIds: string[] = [];
  if (original!.selected_addon_ids.length > 0) {
    const { data: validAddons } = await supabase
      .from("task_type_addons")
      .select("id")
      .eq("task_type_id", original!.task_type_id)
      .eq("active", true)
      .in("id", original!.selected_addon_ids);
    addonIds = (validAddons ?? []).map((a) => a.id as string);
  }

  // Prices are placeholders: the pricing and fee triggers recompute them.
  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      requester_id: user.id,
      task_type_id: original!.task_type_id,
      title: original!.task_types?.name ?? original!.title,
      description: original!.description,
      address: original!.address,
      zip_code: original!.zip_code,
      lat: original!.lat,
      lng: original!.lng,
      quantity: original!.quantity,
      selected_addon_ids: addonIds,
      preferred_doer_id: original!.doer_id,
      price_cents: 0,
      platform_fee_cents: 0,
      doer_payout_cents: 0,
    })
    .select("id, preferred_doer_id")
    .single();
  if (error || !task) {
    console.error("rebook insert failed:", error?.message);
    fail("insert_failed");
  }

  await supabase.from("task_status_history").insert({
    task_id: task!.id,
    status: "requested",
    changed_by_actor: "requester",
    changed_by_user: user.id,
    note: "Rebooked from an earlier job",
  });

  const service = createServiceClient();
  try {
    await transitionTask(service, {
      taskId: task!.id,
      from: "requested",
      to: "matching",
      actor: "system",
      changedByUser: null,
    });
  } catch (e) {
    console.error("rebook publish to matching failed:", e);
  }

  // The database drops the preference if the Doer can't take work right
  // now, in which case the task simply goes to every Doer.
  if (task!.preferred_doer_id) {
    await notify(
      task!.preferred_doer_id as string,
      "rebook_offer",
      "A past customer booked you again",
      `They asked for you first. It's yours to accept for the next ${REBOOK_OFFER_HOURS} hours before it goes to other Doers.`,
      { task_id: task!.id }
    );
  }

  redirect(`/tasks/${task!.id}?rebooked=1`);
}
