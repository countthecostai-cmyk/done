import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TaskActions } from "@/components/TaskActions";
import { retryPayment } from "@/app/tasks/actions";
import { PromoCodeForm } from "@/components/PromoCodeForm";
import { TaskDetailRealtime } from "@/components/Realtime";
import { TaskMessages } from "@/components/TaskMessages";
import { GuaranteeBadge } from "@/components/GuaranteeBadge";
import { rebookTask } from "@/app/tasks/rebook/actions";
import { TIER_LABELS, REBOOK_OFFER_HOURS, type DoerTier } from "@/lib/doer-tier";
import { STATUS_LABELS, PROMO_LOCKED_STATUSES, type TaskStatus } from "@/lib/task-state-machine";
import { formatChargeBreakdown } from "@/lib/pricing";
import { isOverdueForExpiry, timeUntilExpiry, TASK_EXPIRY_HOURS } from "@/lib/task-expiry";
import { runExpirySweep } from "@/lib/task-expiry-server";
import type {
  Message,
  Payment,
  Profile,
  Review,
  Task,
  TaskStatusHistoryRow,
  TaskType,
} from "@/lib/database.types";

export const dynamic = "force-dynamic";

export default async function TaskDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    payment_error?: string;
    paid?: string;
    payment_open?: string;
    rebooked?: string;
    rebook_error?: string;
  }>;
}) {
  const { id } = await params;
  const { payment_error, paid, payment_open, rebooked, rebook_error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/sign-in?next=/tasks/${id}`);

  const taskQuery = () =>
    supabase
      .from("tasks")
      .select(
        "*, task_types(*), requester:profiles!tasks_requester_id_fkey(*), doer:profiles!tasks_doer_id_fkey(*), preferred:profiles!tasks_preferred_doer_id_fkey(full_name)"
      )
      .eq("id", id)
      .maybeSingle();

  let { data: taskData } = await taskQuery();
  if (!taskData) notFound();

  // Past its 24 hours with no Doer but the scheduled sweep hasn't run yet:
  // expire it now so the Requester sees their options, not a stale spinner.
  if (isOverdueForExpiry(taskData as Task) && (await runExpirySweep()) > 0) {
    ({ data: taskData } = await taskQuery());
    if (!taskData) notFound();
  }

  const task = taskData as unknown as Task & {
    task_types: TaskType | null;
    requester: Profile | null;
    doer: Profile | null;
    preferred: Pick<Profile, "full_name"> | null;
  };

  const isRequester = task.requester_id === user.id;
  if (!isRequester) notFound(); // this app is Requester-only; nothing else to show them here

  const doerForStats = task.doer_id ?? task.preferred_doer_id;
  const [{ data: history }, { data: existingReview }, { data: messages }, { data: payment }, { data: doerStats }] = await Promise.all([
    supabase
      .from("task_status_history")
      .select("*")
      .eq("task_id", id)
      .order("created_at", { ascending: true }),
    supabase.from("reviews").select("*").eq("task_id", id).eq("rater_id", user.id).maybeSingle(),
    task.doer_id
      ? supabase.from("messages").select("*").eq("task_id", id).order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as Message[] }),
    task.doer_id
      ? supabase.from("payments").select("status, failure_message").eq("task_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    doerForStats
      ? supabase.rpc("doer_public_stats", { uid: doerForStats }).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // A confirmed task whose payment never went through (checkout couldn't
  // start, was abandoned, or the card failed) can be paid again from here.
  const paymentRow = payment as Pick<Payment, "status" | "failure_message"> | null;
  const needsPayment = task.status === "payout_pending" && paymentRow?.status !== "succeeded";
  // Paid through Done: the Done Guarantee applies and the Doer can be rebooked.
  const paidInApp = paymentRow?.status === "succeeded" || paymentRow?.status === "partially_refunded";
  const stats = doerStats as { paid_jobs_count: number; rating_avg: number | null; tier: DoerTier } | null;
  const offerOpen =
    task.status === "matching" && !task.doer_id && !!task.preferred_until && new Date(task.preferred_until) > new Date();
  const guaranteeOpenStatuses = ["requested", "matching", "accepted", "scheduled", "en_route", "arrived", "in_progress", "completed", "payout_pending", "payout_completed"];

  let photoUrl: string | null = null;
  if (task.completion_photo_url) {
    const { data: signed } = await supabase.storage
      .from("task-photos")
      .createSignedUrl(task.completion_photo_url, 3600);
    photoUrl = signed?.signedUrl ?? null;
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <TaskDetailRealtime taskId={task.id} />

      {paid && (
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          Payment received — thank you! Your Doer will be paid out shortly.
        </div>
      )}
      {payment_error && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This task is confirmed, but we couldn&apos;t start the payment just now. Please try again
          with Pay now below.
        </div>
      )}
      {rebooked && (
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          Booked again. We&apos;ve offered it to {task.preferred?.full_name ?? "your Doer"} first.
        </div>
      )}
      {rebook_error && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {rebook_error === "out_of_area"
            ? "Done isn't available at this address anymore, so we couldn't book it again."
            : rebook_error === "type_unavailable"
              ? "This kind of task isn't offered right now, so we couldn't book it again."
              : "We couldn't book this again just now. Please try again, or request a new task."}
        </div>
      )}
      {payment_open && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Your last checkout is still open. Finish it in the Stripe tab, or try Pay now again in
          about half an hour.
        </div>
      )}

      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{task.task_types?.name ?? task.title}</h1>
          <p className="text-sm text-neutral-500">{task.address}</p>
        </div>
        <span className="rounded-full bg-neutral-900 px-3 py-1 text-xs font-medium text-white">
          {STATUS_LABELS[task.status]}
        </span>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 rounded-lg border border-neutral-200 bg-white p-4 text-sm">
        <div>
          <p className="text-neutral-500">Total</p>
          <p className="font-medium">
            {formatChargeBreakdown(task.price_cents, task.tip_cents, task.currency, task.discount_cents, {
              serviceFeeCents: task.service_fee_cents ?? 0,
              creditCents: task.credit_applied_cents ?? 0,
            })}
          </p>
          {isRequester && (task.service_fee_cents ?? 0) > 0 && !["payout_completed", "cancelled", "refunded"].includes(task.status) && (
            <p className="mt-1 text-xs text-neutral-500">
              <Link href="/plus" className="underline">Done Plus</Link> members pay no service fee.
            </p>
          )}
          {task.is_plus && (
            <p className="mt-1 text-xs text-neutral-500">Done Plus: no service fee, priority matching.</p>
          )}
        </div>
        <div>
          <p className="text-neutral-500">Doer</p>
          <p className="font-medium">{task.doer?.full_name ?? "Finding a Doer…"}</p>
          {task.doer_id && stats && (
            <p className="mt-1 text-xs text-neutral-500">
              {TIER_LABELS[stats.tier]}
              {stats.paid_jobs_count > 0 &&
                ` · ${stats.paid_jobs_count} paid job${stats.paid_jobs_count === 1 ? "" : "s"} on Done`}
              {stats.rating_avg != null && ` · ${Number(stats.rating_avg).toFixed(1)}★`}
            </p>
          )}
          {task.is_repeat_pair && (task.service_fee_cents ?? 0) > 0 && (
            <p className="mt-1 text-xs text-green-700">Repeat-Doer rate: you pay a lower service fee.</p>
          )}
        </div>
      </div>

      {guaranteeOpenStatuses.includes(task.status) && (
        <div className="mb-6">
          <GuaranteeBadge variant="panel" covered={paidInApp} />
        </div>
      )}

      {offerOpen && (
        <p className="mb-6 rounded-lg bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
          We&apos;ve offered this to {task.preferred?.full_name ?? "your Doer"} first. If they
          don&apos;t accept within {REBOOK_OFFER_HOURS} hours of booking, it opens to every Doer.
        </p>
      )}

      {task.status === "matching" && !task.doer_id && task.expires_at && (
        <p className="mb-6 rounded-lg bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
          We&apos;re finding you a Doer. If nobody accepts in the next{" "}
          {timeUntilExpiry(task.expires_at)}, we&apos;ll close this request and let you know. You
          won&apos;t be charged.
        </p>
      )}

      {task.status === "expired" && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No Doer accepted this task within {TASK_EXPIRY_HOURS} hours, so we closed it. You
          weren&apos;t charged. Post it again to give Doers another {TASK_EXPIRY_HOURS} hours, or
          close it.
        </div>
      )}

      {isRequester && !PROMO_LOCKED_STATUSES.includes(task.status) && (
        <div className="mb-6">
          <PromoCodeForm
            taskId={task.id}
            promoCode={task.promo_code}
            discountCents={task.discount_cents}
            currency={task.currency}
          />
        </div>
      )}

      {task.description && (
        <p className="mb-6 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">{task.description}</p>
      )}

      {photoUrl && (
        <div className="mb-6">
          <p className="mb-2 text-sm font-medium text-neutral-700">Completion photo</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt="Completion proof" className="w-full rounded-lg border border-neutral-200" />
          {task.completion_note && <p className="mt-2 text-sm text-neutral-600">{task.completion_note}</p>}
        </div>
      )}

      {needsPayment && (
        <div className="mb-6 space-y-2">
          {paymentRow?.status === "failed" && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
              Your last payment didn&apos;t go through
              {paymentRow.failure_message ? `: ${paymentRow.failure_message}` : "."}
            </p>
          )}
          <form action={retryPayment.bind(null, task.id)}>
            <button className="w-full rounded-lg bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-700">
              Pay now
            </button>
          </form>
        </div>
      )}

      <div className="mb-6">
        <TaskActions
          taskId={task.id}
          status={task.status}
          isRequester={isRequester}
          tipCents={task.tip_cents}
          alreadyReviewed={!!existingReview}
        />
        {existingReview && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            You rated this Doer {(existingReview as Review).rating}/5.
            {(existingReview as Review).comment ? ` "${(existingReview as Review).comment}"` : ""}
          </p>
        )}
        {paidInApp && task.doer_id && (
          <form action={rebookTask.bind(null, task.id)} className="mt-3">
            <button className="w-full rounded-lg border border-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-900 hover:bg-neutral-50">
              Book {task.doer?.full_name?.split(" ")[0] ?? "this Doer"} again
            </button>
            <p className="mt-1 text-center text-xs text-neutral-500">
              {task.is_plus
                ? "Same job, offered to them first."
                : "Same job, offered to them first, with a lower service fee."}
            </p>
          </form>
        )}
      </div>

      {task.doer_id && (
        <div className="mb-6">
          <TaskMessages
            taskId={task.id}
            currentUserId={user.id}
            otherPartyName={task.doer?.full_name ?? "your Doer"}
            initialMessages={(messages as Message[]) ?? []}
            notice="Keep chat and payment in Done to stay covered by the Done Guarantee. Phone numbers, emails and payment apps are hidden here."
          />
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-semibold text-neutral-700">Timeline</h2>
        <ol className="space-y-3 border-l border-neutral-200 pl-4">
          {((history as TaskStatusHistoryRow[]) ?? []).map((h) => (
            <li key={h.id} className="text-sm">
              <p className="font-medium text-neutral-900">{STATUS_LABELS[h.status as TaskStatus] ?? h.status}</p>
              <p className="text-xs text-neutral-500">
                {new Date(h.created_at).toLocaleString()} · {h.changed_by_actor}
              </p>
              {h.note && <p className="text-xs text-neutral-600">{h.note}</p>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
