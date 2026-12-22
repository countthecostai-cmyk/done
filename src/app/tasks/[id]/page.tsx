import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TaskActions } from "@/components/TaskActions";
import { retryPayment } from "@/app/tasks/actions";
import { PromoCodeForm } from "@/components/PromoCodeForm";
import { TaskDetailRealtime } from "@/components/Realtime";
import { TaskMessages } from "@/components/TaskMessages";
import { TaskOffers } from "@/components/TaskOffers";
import { ClearRequestDraft } from "@/components/ClearRequestDraft";
import { LiveJobTracker } from "@/components/LiveJobTracker";
import { DoerCard, GuaranteeNote } from "@/components/trust/TrustBadges";
import { getPublicDoer } from "@/lib/doer-public";
import { AgreedScopeCard } from "@/components/AgreedScopeCard";
import { ScopeChanges } from "@/components/ScopeChanges";
import { ReportIncidentForm } from "@/components/ReportIncidentForm";
import { SCOPE_CHANGE_OPEN_STATUSES, type TaskScopeChange } from "@/lib/legal";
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
  TaskOffer,
  TaskStatusHistoryRow,
  TaskType,
} from "@/lib/database.types";

export const dynamic = "force-dynamic";

export default async function TaskDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment_error?: string; paid?: string; payment_open?: string; posted?: string }>;
}) {
  const { id } = await params;
  const { payment_error, paid, payment_open, posted } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/sign-in?next=/tasks/${id}`);

  const taskQuery = () =>
    supabase
      .from("tasks")
      .select("*, task_types(*), requester:profiles!tasks_requester_id_fkey(*), doer:profiles!tasks_doer_id_fkey(*)")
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
  };

  const isRequester = task.requester_id === user.id;
  if (!isRequester) notFound(); // this app is Requester-only; nothing else to show them here

  const [{ data: history }, { data: existingReview }, { data: messages }, { data: payment }, { data: offerRows }, { data: scopeChanges }] = await Promise.all([
    supabase
      .from("task_status_history")
      .select("*")
      .eq("task_id", id)
      .order("created_at", { ascending: true }),
    supabase.from("reviews").select("*").eq("task_id", id).eq("rater_id", user.id).maybeSingle(),
    task.doer_id
      ? supabase.from("messages").select("*").eq("task_id", id).order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as Message[] }),
    task.status === "payout_pending"
      ? supabase.from("payments").select("status, failure_message").eq("task_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    task.offer_cents !== null && task.offer_cents !== undefined
      ? supabase.rpc("list_task_offers", { p_task_id: id })
      : Promise.resolve({ data: [] as TaskOffer[] }),
    task.agreed_scope
      ? supabase.from("task_scope_changes").select("*").eq("task_id", id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as TaskScopeChange[] }),
  ]);
  const offers = (offerRows as TaskOffer[] | null) ?? [];

  // A confirmed task whose payment never went through (checkout couldn't
  // start, was abandoned, or the card failed) can be paid again from here.
  const paymentRow = payment as Pick<Payment, "status" | "failure_message"> | null;
  const needsPayment = task.status === "payout_pending" && paymentRow?.status !== "succeeded";

  // Rating and Verified badge for this task's Doer (doer_profiles is not
  // readable by requesters under RLS; see lib/doer-public.ts).
  const publicDoer = task.doer_id
    ? await getPublicDoer(task.doer_id, task.doer?.full_name ?? "Your Doer", task.doer?.avatar_url ?? null)
    : null;

  let photoUrl: string | null = null;
  if (task.completion_photo_url) {
    const { data: signed } = await supabase.storage
      .from("task-photos")
      .createSignedUrl(task.completion_photo_url, 3600);
    photoUrl = signed?.signedUrl ?? null;
  }

  // Photos the Customer attached when posting (0020).
  const requestPhotoPaths = task.request_photo_paths ?? [];
  let requestPhotoUrls: string[] = [];
  if (requestPhotoPaths.length > 0) {
    const { data: signedList } = await supabase.storage
      .from("request-photos")
      .createSignedUrls(requestPhotoPaths, 3600);
    requestPhotoUrls = (signedList ?? []).map((s) => s.signedUrl).filter((u): u is string => Boolean(u));
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <TaskDetailRealtime taskId={task.id} />
      {posted && <ClearRequestDraft />}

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
        <span className="shrink-0 rounded-full bg-ink px-3 py-1 text-xs font-medium text-white">
          {STATUS_LABELS[task.status]}
        </span>
      </div>

      <LiveJobTracker status={task.status} />

      {publicDoer && (
        <div className="mb-6 rounded-2xl border border-neutral-200 bg-white p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">Your Doer</p>
          <DoerCard doer={publicDoer} />
          <div className="mt-3 border-t border-neutral-100 pt-3">
            <GuaranteeNote compact />
          </div>
        </div>
      )}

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
        </div>
      </div>

      {task.offer_cents !== null && task.offer_cents !== undefined &&
        (["matching", "expired"].includes(task.status) || offers.length > 0) && (
        <TaskOffers
          taskId={task.id}
          offerCents={task.offer_cents}
          offers={offers}
          canNegotiate={task.status === "matching" && !task.doer_id}
          canRaise={["matching", "expired"].includes(task.status) && !task.doer_id}
          isPlusMember={task.is_plus}
        />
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

      {requestPhotoUrls.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {requestPhotoUrls.map((src, i) => (
            <a key={src} href={src} target="_blank" rel="noreferrer" className="block h-24 w-24 overflow-hidden rounded-lg border border-neutral-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Your photo ${i + 1}`} className="h-full w-full object-cover" />
            </a>
          ))}
        </div>
      )}
      {task.agreed_scope ? (
        <div className="mb-6 space-y-3">
          <AgreedScopeCard
            scope={task.agreed_scope}
            version={task.agreed_scope_version}
            agreedAt={task.agreed_scope_at}
            viewer="requester"
          />
          <ScopeChanges
            taskId={task.id}
            changes={(scopeChanges as TaskScopeChange[]) ?? []}
            currentUserId={user.id}
            canPropose={(SCOPE_CHANGE_OPEN_STATUSES as readonly string[]).includes(task.status)}
            otherPartyName={task.doer?.full_name ?? "your Doer"}
          />
        </div>
      ) : (
        task.description && (
          <p className="mb-6 rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">{task.description}</p>
        )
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
      </div>

      {task.doer_id && (
        <div className="mb-6">
          <TaskMessages
            taskId={task.id}
            currentUserId={user.id}
            otherPartyName={task.doer?.full_name ?? "your Doer"}
            initialMessages={(messages as Message[]) ?? []}
          />
        </div>
      )}

      <div className="mb-6">
        <ReportIncidentForm taskId={task.id} />
      </div>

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
