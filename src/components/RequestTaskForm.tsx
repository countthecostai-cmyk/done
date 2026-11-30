"use client";

import { useActionState, useMemo, useState } from "react";
import { createTask } from "@/app/request/actions";
import {
  dollarsToCents,
  estimateServiceFeeCents,
  formatCents,
  MAX_OFFER_CENTS,
  minOfferCents,
} from "@/lib/pricing";
import type { Category, TaskType, TaskTypeAddon } from "@/lib/database.types";

type TaskTypeWithAddons = TaskType & { task_type_addons: TaskTypeAddon[] };

export function RequestTaskForm({
  categories,
  isPlusMember = false,
  initialTaskTypeSlug,
}: {
  categories: (Category & { task_types: TaskTypeWithAddons[] })[];
  isPlusMember?: boolean;
  /** Preselect this task type (from a home-page tile). Unknown slugs fall back to the first type. */
  initialTaskTypeSlug?: string;
}) {
  const allTypes = useMemo(() => categories.flatMap((c) => c.task_types), [categories]);
  const [taskTypeId, setTaskTypeId] = useState(
    allTypes.find((t) => t.slug === initialTaskTypeSlug)?.id ?? allTypes[0]?.id ?? ""
  );
  const [quantity, setQuantity] = useState(1);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [offer, setOffer] = useState("");
  const [state, formAction, pending] = useActionState(createTask, undefined);

  const selectedType = allTypes.find((t) => t.id === taskTypeId);

  // Switching task type invalidates any addons selected for the previous
  // one — cleared here, at the point of the change, rather than in an
  // effect (avoids a synchronous setState-in-effect cascading render).
  function selectTaskType(id: string) {
    setTaskTypeId(id);
    setSelectedAddonIds([]);
  }

  // No set price: the customer names their own offer, at or above the task
  // type's minimum. Doers accept it or counter.
  const minimum = minOfferCents(selectedType);
  const offerCents = dollarsToCents(offer);
  const offerValid =
    Number.isFinite(offerCents) && offerCents >= minimum && offerCents <= MAX_OFFER_CENTS;
  const serviceFee = offerValid ? estimateServiceFeeCents(offerCents, isPlusMember) : 0;
  const needsQuantity =
    selectedType?.pricing_model === "hourly" ||
    selectedType?.pricing_model === "quantity" ||
    selectedType?.pricing_model === "distance";

  function toggleAddon(id: string) {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]
    );
  }

  return (
    <form action={formAction} className="space-y-5 rounded-lg border border-neutral-200 bg-white p-6">
      <div>
        <label className="block text-sm font-medium text-neutral-700">Task type</label>
        <div className="mt-2 space-y-4">
          {categories.map((category) =>
            category.task_types.length === 0 ? null : (
              <div key={category.id}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  {category.icon} {category.name}
                </p>
                <div className="grid gap-2">
                  {category.task_types.map((type) => (
                    <label
                      key={type.id}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                        taskTypeId === type.id
                          ? "border-cobalt bg-cobalt-50 ring-1 ring-cobalt"
                          : "border-neutral-200 hover:border-neutral-300"
                      }`}
                    >
                      <span>
                        <span className="font-medium">{type.name}</span>
                        {type.description && (
                          <span className="block text-xs text-neutral-500">{type.description}</span>
                        )}
                      </span>
                      <input
                        type="radio"
                        name="task_type_id"
                        value={type.id}
                        checked={taskTypeId === type.id}
                        onChange={() => selectTaskType(type.id)}
                        className="h-4 w-4"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      </div>

      {needsQuantity && (
        <div>
          <label className="block text-sm font-medium text-neutral-700" htmlFor="quantity">
            {selectedType?.unit_label ? `Number of ${selectedType.unit_label}s` : "Quantity"}
          </label>
          <input
            id="quantity"
            name="quantity"
            type="number"
            min={1}
            step="0.5"
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="mt-1 w-32 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
      )}

      {selectedType && selectedType.task_type_addons.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-neutral-700">Extras you need (optional)</label>
          <div className="mt-2 grid gap-2">
            {selectedType.task_type_addons.map((addon) => (
              <label
                key={addon.id}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 text-sm"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedAddonIds.includes(addon.id)}
                    onChange={() => toggleAddon(addon.id)}
                    className="h-4 w-4"
                  />
                  {addon.name}
                </span>
              </label>
            ))}
          </div>
          {selectedAddonIds
            .filter((id) => selectedType.task_type_addons.some((a) => a.id === id))
            .map((id) => (
              <input key={id} type="hidden" name="selected_addon_ids" value={id} />
            ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <label className="block text-sm font-medium text-neutral-700" htmlFor="address">
            Address
          </label>
          <input
            id="address"
            name="address"
            type="text"
            required
            placeholder="123 Main St, Austin, TX"
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700" htmlFor="zip_code">
            ZIP code
          </label>
          <input
            id="zip_code"
            name="zip_code"
            type="text"
            inputMode="numeric"
            pattern="\d{5}"
            maxLength={5}
            required
            placeholder="78701"
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-neutral-700" htmlFor="description">
          Notes for your Doer (optional)
        </label>
        <textarea
          id="description"
          name="description"
          rows={3}
          className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-neutral-700" htmlFor="offer">
          Your offer
        </label>
        <div className="mt-1 flex items-center gap-2">
          <span className="text-lg text-neutral-500">$</span>
          <input
            id="offer"
            name="offer"
            type="text"
            inputMode="decimal"
            required
            value={offer}
            onChange={(e) => setOffer(e.target.value)}
            placeholder={(minimum / 100).toFixed(0)}
            aria-describedby="offer-help"
            className="w-36 rounded-lg border border-neutral-300 px-3 py-2 text-lg font-semibold"
          />
        </div>
        <p id="offer-help" className="mt-1 text-xs text-neutral-500">
          Name your price. Minimum {formatCents(minimum)} for {selectedType?.name ?? "this task"}. Doers can
          accept it or send a counter-offer, and you choose.
        </p>
        {offer !== "" && !offerValid && (
          <p className="mt-1 text-xs text-red-600">
            {Number.isFinite(offerCents) && offerCents > MAX_OFFER_CENTS
              ? `Offers can be at most ${formatCents(MAX_OFFER_CENTS)}.`
              : `Your offer must be at least ${formatCents(minimum)}.`}
          </p>
        )}
      </div>

      <div className="space-y-1 rounded-lg bg-neutral-50 px-4 py-3">
        <div className="flex items-center justify-between text-sm text-neutral-600">
          <span>Your offer</span>
          <span>{offerValid ? formatCents(offerCents) : "—"}</span>
        </div>
        <div className="flex items-center justify-between text-sm text-neutral-600">
          <span>Service fee</span>
          <span>{isPlusMember ? "Free with Done Plus" : offerValid ? formatCents(serviceFee) : "—"}</span>
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className="text-sm text-neutral-600">Total if accepted</span>
          <span className="text-lg font-semibold">{offerValid ? formatCents(offerCents + serviceFee) : "—"}</span>
        </div>
        {!isPlusMember && (
          <p className="pt-1 text-xs text-neutral-500">
            <a href="/plus" className="underline">Done Plus</a> members pay no service fee and get 5% back.
          </p>
        )}
        <p className="pt-1 text-xs text-neutral-500">
          If you accept a counter-offer, the service fee follows the new price. You&apos;re charged only after you
          confirm the task is done.
        </p>
      </div>

      {state?.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}

      <button
        type="submit"
        disabled={pending || !taskTypeId || !offerValid}
        className="w-full rounded-lg bg-cobalt px-4 py-2.5 text-sm font-semibold text-white hover:bg-cobalt-dark disabled:opacity-50"
      >
        {pending ? "Submitting…" : "Post my offer"}
      </button>
    </form>
  );
}
