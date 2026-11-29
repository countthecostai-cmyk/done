import type { AgreedScope } from "@/lib/legal";

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
}

/**
 * The scope both sides agreed to, frozen at acceptance (tasks.agreed_scope),
 * plus a short reminder that anything outside it isn't covered.
 */
export function AgreedScopeCard({
  scope,
  version,
  agreedAt,
  viewer,
}: {
  scope: AgreedScope | null;
  version: number;
  agreedAt: string | null;
  viewer: "requester" | "doer";
}) {
  if (!scope) return null;
  const other = viewer === "requester" ? "your Doer" : "the Customer";
  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-4" aria-labelledby="agreed-scope-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="agreed-scope-heading" className="text-sm font-semibold text-neutral-900">
          Agreed task
        </h2>
        <p className="text-xs text-neutral-500">
          {version > 1 ? `Version ${version}` : "Original"}
          {agreedAt ? ` · ${new Date(agreedAt).toLocaleString()}` : ""}
        </p>
      </div>
      <p className="mt-2 text-sm font-medium text-neutral-900">{scope.title}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-700">{scope.description}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-neutral-600">
        <dt>Where</dt>
        <dd className="text-neutral-800">{scope.address}</dd>
        {scope.quantity != null && (
          <>
            <dt>Amount</dt>
            <dd className="text-neutral-800">
              {scope.quantity} {scope.unit_label ?? ""}
            </dd>
          </>
        )}
        {(scope.addons ?? []).length > 0 && (
          <>
            <dt>Add-ons</dt>
            <dd className="text-neutral-800">{(scope.addons ?? []).join(", ")}</dd>
          </>
        )}
        <dt>{viewer === "doer" ? "Your payout" : "Price"}</dt>
        <dd className="text-neutral-800">
          {money(viewer === "doer" ? scope.doer_payout_cents : scope.price_cents, scope.currency)}
        </dd>
      </dl>
      <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
        Only this work is covered by Done. Anything else you and {other} arrange outside it is between you, at your own
        risk. To change the task, send a change request below so you both agree in the app.
      </p>
    </section>
  );
}
