"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { transitionTask } from "@/lib/task-transitions";
import { isZipInServiceArea } from "@/lib/service-area";
import { dollarsToCents, formatCents, MAX_OFFER_CENTS, minOfferCents } from "@/lib/pricing";
import { findProhibitedReason } from "@/lib/prohibited";
import { legalErrorMessage } from "@/lib/legal";
import { headers } from "next/headers";
import type { ServiceArea } from "@/lib/database.types";
import { redirect } from "next/navigation";
import { z } from "zod";

const createTaskSchema = z.object({
  task_type_id: z.string().uuid(),
  address: z.string().min(3, "Enter a valid address"),
  zip_code: z.string().regex(/^\d{5}$/, "Enter a valid 5-digit ZIP code"),
  quantity: z.coerce.number().positive().optional(),
  description: z.string().max(2000).optional(),
  selected_addon_ids: z.array(z.string().uuid()).default([]),
  offer: z.string().min(1, "Enter your offer"),
  photo_paths: z.array(z.string()).max(5, "You can add up to 5 photos.").default([]),
});

export async function createTask(
  _prevState: { error?: string } | undefined,
  formData: FormData
): Promise<{ error?: string }> {
  const parsed = createTaskSchema.safeParse({
    task_type_id: formData.get("task_type_id"),
    address: formData.get("address"),
    zip_code: formData.get("zip_code"),
    quantity: formData.get("quantity") || undefined,
    description: formData.get("description") || undefined,
    selected_addon_ids: formData.getAll("selected_addon_ids"),
    offer: String(formData.get("offer") ?? ""),
    photo_paths: formData.getAll("photo_paths").map(String).filter(Boolean),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  if (formData.get("scope_ack") !== "on") {
    return { error: "Please confirm the task details and the prohibited-task rules." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  // Photos were uploaded from the device straight to the Customer's own
  // folder. Only accept paths in that folder (the database checks too).
  const photoPattern = new RegExp(
    `^${user.id}/[A-Za-z0-9_-]{1,80}\\.(jpg|jpeg|png|webp|heic)$`
  );
  if (parsed.data.photo_paths.some((p) => !photoPattern.test(p))) {
    return { error: "One of your photos didn't upload. Please remove it and try again." };
  }

  const { data: taskType, error: taskTypeError } = await supabase
    .from("task_types")
    .select("id, name, active, min_price_cents")
    .eq("id", parsed.data.task_type_id)
    .maybeSingle();
  if (taskTypeError || !taskType || !taskType.active) {
    return { error: "That task type is not available." };
  }

  // The customer names their own price. It must be at least this task
  // type's minimum (the database enforces the same rule; this is the
  // friendly message).
  const offerCents = dollarsToCents(parsed.data.offer);
  if (!Number.isFinite(offerCents)) {
    return { error: "Enter your offer in dollars, like 45 or 45.50." };
  }
  const minimum = minOfferCents(taskType);
  if (offerCents < minimum) {
    return { error: `Your offer must be at least ${formatCents(minimum)}.` };
  }
  if (offerCents > MAX_OFFER_CENTS) {
    return { error: `Offers can be at most ${formatCents(MAX_OFFER_CENTS)}.` };
  }

  // First-pass prohibited-task screen (lib/prohibited.ts). Obvious cases are
  // stopped before any Doer sees them; reports and admin review catch the rest.
  const prohibitedReason = findProhibitedReason(taskType.name, parsed.data.description);
  if (prohibitedReason) {
    return {
      error: `This looks like ${prohibitedReason}, which isn't allowed on Done. Change the description, or contact support if we got it wrong.`,
    };
  }

  // Service-area gate: zero active rows means the platform hasn't
  // configured launch markets yet, so every zip is allowed (see
  // service-area.ts for why unconfigured must mean open, not blocked).
  // Read with the requester's own RLS-scoped client — service_areas_select
  // grants "active = true" rows to anyone, so this needs no service role.
  const { data: activeServiceAreas } = await supabase
    .from("service_areas")
    .select("zip_codes")
    .eq("active", true);
  const areas = (activeServiceAreas as Pick<ServiceArea, "zip_codes">[] | null) ?? [];
  if (!isZipInServiceArea(parsed.data.zip_code, areas)) {
    return { error: "Done isn't available in your area yet." };
  }

  // Never trust client-submitted addon ids as-is: keep only ids that are
  // real, active add-ons belonging to *this* task type. This also protects
  // the denormalized selected_addon_ids stored on the task from carrying
  // stale/mismatched ids even though compute_task_pricing() would ignore
  // them anyway (it joins on task_type_id) — data integrity, not just price.
  let selectedAddonIds: string[] = [];
  if (parsed.data.selected_addon_ids.length > 0) {
    const { data: validAddons } = await supabase
      .from("task_type_addons")
      .select("id")
      .eq("task_type_id", taskType.id)
      .eq("active", true)
      .in("id", parsed.data.selected_addon_ids);
    selectedAddonIds = (validAddons ?? []).map((a) => a.id);
  }

  // price_cents / platform_fee_cents / doer_payout_cents are placeholders —
  // the tasks_price_from_offer trigger (0018) sets them from offer_cents on
  // insert. Never trust these values.
  const { data: task, error: insertError } = await supabase
    .from("tasks")
    .insert({
      requester_id: user.id,
      task_type_id: taskType.id,
      title: taskType.name,
      description: parsed.data.description ?? null,
      address: parsed.data.address,
      zip_code: parsed.data.zip_code,
      quantity: parsed.data.quantity ?? null,
      selected_addon_ids: selectedAddonIds,
      offer_cents: offerCents,
      // Only sent when there are photos, so posting keeps working on a
      // database that hasn't had 0020 applied yet.
      ...(parsed.data.photo_paths.length > 0 ? { request_photo_paths: parsed.data.photo_paths } : {}),
      price_cents: 0,
      platform_fee_cents: 0,
      doer_payout_cents: 0,
    })
    .select()
    .single();

  if (insertError || !task) {
    if (insertError?.hint) return { error: legalErrorMessage(insertError) };
    return { error: insertError?.message ?? "Could not create task." };
  }

  await supabase.from("task_status_history").insert({
    task_id: task.id,
    status: "requested",
    changed_by_actor: "requester",
    changed_by_user: user.id,
  });

  const service = createServiceClient();

  // The Customer's confirmation of this exact task (and the prohibited list),
  // stamped and stored by the database. Without it the task can't be
  // published (tasks_enforce_scope_on_status, 0021), so a failure here
  // cancels the draft instead of leaving it stuck.
  const userAgent = (await headers()).get("user-agent")?.slice(0, 500) ?? null;
  const { error: ackError } = await supabase.rpc("record_task_scope_acceptance", {
    p_task_id: task.id,
    p_context: "task_post",
    p_user_agent: userAgent,
  });
  if (ackError) {
    try {
      await transitionTask(service, {
        taskId: task.id,
        from: "requested",
        to: "cancelled",
        actor: "system",
        changedByUser: null,
        note: "Scope confirmation could not be recorded",
      });
    } catch (e) {
      console.error("cancel after failed scope ack failed:", e);
    }
    return { error: legalErrorMessage(ackError) };
  }

  // No quoting step for flat-priced task types yet — publish immediately.
  // This is a genuine system transition, so it goes through the
  // service-role client rather than the requester's RLS-scoped session.
  try {
    await transitionTask(service, {
      taskId: task.id,
      from: "requested",
      to: "matching",
      actor: "system",
      changedByUser: null,
    });
  } catch (e) {
    console.error("auto-publish to matching failed:", e);
  }

  redirect(`/tasks/${task.id}?posted=1`);
}
