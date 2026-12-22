import { createClient } from "@/lib/supabase/server";
import { RequestTaskForm } from "@/components/RequestTaskForm";
import { getPlusStatus } from "@/lib/plus";
import { hasCurrentAcceptance } from "@/lib/legal";
import { AcceptAgreementForm } from "@/components/AcceptAgreementForm";
import type { Category, TaskType, TaskTypeAddon } from "@/lib/database.types";

export const dynamic = "force-dynamic";

type TaskTypeWithAddons = TaskType & { task_type_addons: TaskTypeAddon[] };

export default async function NewRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; resume?: string }>;
}) {
  const { type: typeSlug, resume } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Signed-in accounts made before the Terms existed (or before a new
  // version) accept here first; the database refuses a new task without it
  // anyway (0021).
  if (user && !(await hasCurrentAcceptance(supabase, user.id, "customer_terms"))) {
    return (
      <div className="px-6 py-10">
        <AcceptAgreementForm document="customer_terms" redirectPath="/request/new" />
      </div>
    );
  }

  // Anyone can fill in the form. Signing in is asked for only when they
  // post, and what they typed is kept on the device meanwhile.
  const [plus, { data: categories }, { data: suggestions }, { data: lastTask }] = await Promise.all([
    user ? getPlusStatus(supabase, user.id) : Promise.resolve({ isMember: false }),
    supabase
      .from("categories")
      .select("*, task_types(*, task_type_addons(*))")
      .eq("active", true)
      .order("sort_order"),
    // Fails quietly (null) until migration 0020 is applied.
    supabase.rpc("suggested_offers"),
    user
      ? supabase
          .from("tasks")
          .select("address, zip_code")
          .eq("requester_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const marketPrices: Record<string, number> = {};
  for (const row of (suggestions as { task_type_id: string; suggested_cents: number }[] | null) ?? []) {
    marketPrices[row.task_type_id] = row.suggested_cents;
  }
  const last = lastTask as { address: string | null; zip_code: string | null } | null;

  const categoriesWithTypes =
    (categories as (Category & { task_types: TaskTypeWithAddons[] })[] | null)?.map((c) => ({
      ...c,
      task_types: c.task_types
        .filter((t) => t.active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((t) => ({
          ...t,
          task_type_addons: t.task_type_addons
            .filter((a) => a.active)
            .sort((a, b) => a.sort_order - b.sort_order),
        })),
    })) ?? [];

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="mb-1 text-2xl font-semibold">Get it done</h1>
      <p className="mb-6 text-sm text-neutral-500">
        Tell us what you need and name your price. Doers accept or counter, and you only pay once it&apos;s done.
      </p>
      {categoriesWithTypes.every((c) => c.task_types.length === 0) ? (
        <p className="rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-500">
          No task types are configured yet. Once Supabase is connected and migrations are applied,
          Car Wash Pickup will show up here automatically.
        </p>
      ) : (
        <RequestTaskForm
          categories={categoriesWithTypes}
          isPlusMember={plus.isMember}
          initialTaskTypeSlug={typeSlug}
          userId={user?.id ?? null}
          marketPrices={marketPrices}
          lastAddress={last?.address ?? ""}
          lastZip={last?.zip_code ?? ""}
          resume={resume === "1"}
        />
      )}
    </div>
  );
}
