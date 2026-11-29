import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Task, TaskType } from "@/lib/database.types";
import { ACTIVE_TASK_STATUSES, STATUS_LABELS } from "@/lib/task-state-machine";
import { formatCents, totalChargeCents } from "@/lib/pricing";
import { RequesterTasksRealtime } from "@/components/Realtime";
import { GuaranteeBadge } from "@/components/GuaranteeBadge";
import { rebookTask } from "@/app/tasks/rebook/actions";

export const dynamic = "force-dynamic";

type TaskWithType = Task & { task_types: Pick<TaskType, "name" | "slug"> | null };

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  const [{ data: profile }, { data: myRequests }, { data: paidPayments }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("tasks")
      .select("*, task_types(name, slug)")
      .eq("requester_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("task_id")
      .eq("requester_id", user.id)
      .in("status", ["succeeded", "partially_refunded"]),
  ]);

  const tasks = (myRequests as TaskWithType[]) ?? [];
  const active = tasks.filter((t) => ACTIVE_TASK_STATUSES.includes(t.status));
  const past = tasks.filter((t) => !ACTIVE_TASK_STATUSES.includes(t.status));

  // "Your Doers": the most recent job paid through Done with each Doer,
  // newest first. Only paid jobs qualify for one-tap rebook.
  const paidTaskIds = new Set(((paidPayments as { task_id: string }[] | null) ?? []).map((p) => p.task_id));
  const latestByDoer = new Map<string, TaskWithType>();
  for (const t of tasks) {
    if (t.doer_id && paidTaskIds.has(t.id) && !latestByDoer.has(t.doer_id)) latestByDoer.set(t.doer_id, t);
  }
  const doerIds = [...latestByDoer.keys()].slice(0, 5);
  const { data: doerProfiles } = doerIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", doerIds)
    : { data: [] as Pick<Profile, "id" | "full_name">[] };
  const doerNames = new Map(
    ((doerProfiles as Pick<Profile, "id" | "full_name">[] | null) ?? []).map((p) => [p.id, p.full_name])
  );

  return (
    <div className="mx-auto max-w-4xl space-y-10 px-6 py-10">
      <RequesterTasksRealtime userId={user.id} />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            Hi {(profile as Profile | null)?.full_name?.split(" ")[0] ?? "there"} 👋
          </h1>
          <div className="mt-2">
            <GuaranteeBadge />
          </div>
        </div>
        <Link
          href="/request/new"
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800"
        >
          + New request
        </Link>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-medium">Active tasks</h2>
        <TaskList tasks={active} emptyLabel="Nothing active right now." />
      </section>

      {doerIds.length > 0 && (
        <section>
          <h2 className="mb-1 text-lg font-medium">Your Doers</h2>
          <p className="mb-3 text-sm text-neutral-500">
            Book someone again in one tap. They get it first, and repeat jobs have a lower service fee.
          </p>
          <ul className="divide-y divide-neutral-200 overflow-hidden rounded-lg border border-neutral-200 bg-white">
            {doerIds.map((doerId) => {
              const t = latestByDoer.get(doerId)!;
              const name = doerNames.get(doerId) ?? "Your Doer";
              return (
                <li key={doerId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-neutral-900">{name}</p>
                    <p className="truncate text-sm text-neutral-500">
                      {t.task_types?.name ?? t.title} · {t.address}
                    </p>
                  </div>
                  <form action={rebookTask.bind(null, t.id)}>
                    <button className="shrink-0 rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-800">
                      Book again
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-medium">Past tasks</h2>
          <Link href="/receipts" className="text-sm font-medium text-neutral-900 underline">
            Receipts &amp; history
          </Link>
        </div>
        <TaskList tasks={past.slice(0, 5)} emptyLabel="You haven't completed anything yet." />
      </section>
    </div>
  );
}

function TaskList({ tasks, emptyLabel }: { tasks: TaskWithType[]; emptyLabel: string }) {
  if (tasks.length === 0) {
    return <p className="text-sm text-neutral-500">{emptyLabel}</p>;
  }
  return (
    <ul className="divide-y divide-neutral-200 overflow-hidden rounded-lg border border-neutral-200 bg-white">
      {tasks.map((task) => (
        <li key={task.id}>
          <Link
            href={`/tasks/${task.id}`}
            className="flex items-center justify-between px-4 py-3 hover:bg-neutral-50"
          >
            <div>
              <p className="font-medium text-neutral-900">
                {task.task_types?.name ?? task.title}
              </p>
              <p className="text-sm text-neutral-500">{task.address}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-neutral-900">
                {formatCents(
                  totalChargeCents(task.price_cents, task.tip_cents, task.discount_cents, {
                    serviceFeeCents: task.service_fee_cents ?? 0,
                    creditCents: task.credit_applied_cents ?? 0,
                  }),
                  task.currency
                )}
              </p>
              <p className="text-xs text-neutral-500">{STATUS_LABELS[task.status]}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
