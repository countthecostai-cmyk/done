"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ProhibitedTasksList } from "@/components/ProhibitedTasksList";
import { createTask } from "@/app/request/actions";
import {
  dollarsToCents,
  estimateServiceFeeCents,
  formatCents,
  MAX_OFFER_CENTS,
  minOfferCents,
  suggestedOfferCents,
} from "@/lib/pricing";
import { loadDraft, loadPhotos, saveDraft, savePhotos } from "@/lib/request-draft";
import { MAX_REQUEST_PHOTOS, uploadRequestPhotos } from "@/lib/request-photos";
import type { Category, TaskType, TaskTypeAddon } from "@/lib/database.types";

type TaskTypeWithAddons = TaskType & { task_type_addons: TaskTypeAddon[] };

function dollars(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

export function RequestTaskForm({
  categories,
  isPlusMember = false,
  initialTaskTypeSlug,
  userId,
  marketPrices = {},
  lastAddress = "",
  lastZip = "",
  resume = false,
}: {
  categories: (Category & { task_types: TaskTypeWithAddons[] })[];
  isPlusMember?: boolean;
  /** Preselect this task type (from a home-page tile). Unknown slugs fall back to the first type. */
  initialTaskTypeSlug?: string;
  /** Signed-in user, or null: signed-out visitors fill the form first and sign in when they post. */
  userId: string | null;
  /** Typical agreed price per task type id (suggested_offers(), 0020). */
  marketPrices?: Record<string, number>;
  /** Address of their last task, to save retyping. */
  lastAddress?: string;
  lastZip?: string;
  /** Back from signing in: post the saved request straight away. */
  resume?: boolean;
}) {
  const router = useRouter();
  const allTypes = useMemo(() => categories.flatMap((c) => c.task_types), [categories]);
  const visibleCategories = categories.filter((c) => c.task_types.length > 0);

  const [taskTypeId, setTaskTypeId] = useState(
    allTypes.find((t) => t.slug === initialTaskTypeSlug)?.id ?? allTypes[0]?.id ?? ""
  );
  const [categoryId, setCategoryId] = useState(
    visibleCategories.find((c) => c.task_types.some((t) => t.id === taskTypeId))?.id ??
      visibleCategories[0]?.id ??
      ""
  );
  const [quantity, setQuantity] = useState(1);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [address, setAddress] = useState(lastAddress);
  const [zip, setZip] = useState(lastZip);
  const [description, setDescription] = useState("");
  const [offer, setOffer] = useState("");
  const [offerEdited, setOfferEdited] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [scopeAck, setScopeAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<"idle" | "uploading" | "posting">("idle");
  const [restored, setRestored] = useState(false);
  const [, startTransition] = useTransition();
  const uploaded = useRef(new Map<File, string>());
  const resumed = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const selectedType = allTypes.find((t) => t.id === taskTypeId);
  const selectedCategory = visibleCategories.find((c) => c.id === categoryId);
  const needsQuantity =
    selectedType?.pricing_model === "hourly" ||
    selectedType?.pricing_model === "quantity" ||
    selectedType?.pricing_model === "distance";

  const addonTotal = (selectedType?.task_type_addons ?? [])
    .filter((a) => selectedAddonIds.includes(a.id))
    .reduce((sum, a) => sum + (a.price_cents ?? 0), 0);
  const market = selectedType ? marketPrices[selectedType.id] : undefined;
  const suggested = suggestedOfferCents(selectedType, needsQuantity ? quantity : null, addonTotal, market);

  const minimum = minOfferCents(selectedType);
  // The offer box starts at a fair price and follows the task until the
  // Customer types their own number.
  const shownOffer = offerEdited ? offer : dollars(suggested);
  const offerCents = dollarsToCents(shownOffer);
  const offerValid =
    Number.isFinite(offerCents) && offerCents >= minimum && offerCents <= MAX_OFFER_CENTS;
  const serviceFee = offerValid ? estimateServiceFeeCents(offerCents, isPlusMember) : 0;
  const addressValid = address.trim().length >= 3;
  const zipValid = /^\d{5}$/.test(zip.trim());

  // Restore a saved draft once, on first load. Photos come back from
  // IndexedDB asynchronously; the text fields are applied in the same step.
  useEffect(() => {
    let cancelled = false;
    loadPhotos().then((files) => {
      if (cancelled) return;
      const d = loadDraft();
      if (d) {
        const presetId = allTypes.find((t) => t.slug === initialTaskTypeSlug)?.id;
        const sameType = !presetId || presetId === d.taskTypeId;
        if (sameType && allTypes.some((t) => t.id === d.taskTypeId)) {
          setTaskTypeId(d.taskTypeId);
          const cat = visibleCategories.find((c) => c.task_types.some((t) => t.id === d.taskTypeId));
          if (cat) setCategoryId(cat.id);
          setQuantity(d.quantity || 1);
          setSelectedAddonIds(d.addonIds ?? []);
          setOffer(d.offer ?? "");
          setOfferEdited(Boolean(d.offerEdited));
        }
        if (d.address) setAddress(d.address);
        if (d.zip) setZip(d.zip);
        if (d.description) setDescription(d.description);
        if (d.scopeAck) setScopeAck(true);
      }
      if (files.length) setPhotos(files.slice(0, MAX_REQUEST_PHOTOS));
      setRestored(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save as they type (after the restore, so we never overwrite a draft with blanks).
  useEffect(() => {
    if (!restored) return;
    const t = setTimeout(() => {
      saveDraft({
        taskTypeId,
        quantity,
        addonIds: selectedAddonIds,
        address,
        zip,
        description,
        offer,
        offerEdited,
        scopeAck,
      });
    }, 300);
    return () => clearTimeout(t);
  }, [restored, taskTypeId, quantity, selectedAddonIds, address, zip, description, offer, offerEdited, scopeAck]);

  useEffect(() => {
    if (restored) void savePhotos(photos);
  }, [photos, restored]);

  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  function selectTaskType(id: string) {
    setTaskTypeId(id);
    // Extras belong to one task type, so they reset on change.
    setSelectedAddonIds([]);
  }

  function selectCategory(id: string) {
    setCategoryId(id);
    const first = visibleCategories.find((c) => c.id === id)?.task_types[0];
    if (first && !visibleCategories.find((c) => c.id === id)?.task_types.some((t) => t.id === taskTypeId)) {
      selectTaskType(first.id);
    }
  }

  function toggleAddon(id: string) {
    setSelectedAddonIds((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  }

  function addPhotos(list: FileList | null) {
    if (!list) return;
    const picked = Array.from(list).filter((f) => f.type.startsWith("image/") || /\.heic$/i.test(f.name));
    setPhotos((prev) => [...prev, ...picked].slice(0, MAX_REQUEST_PHOTOS));
    if (fileInput.current) fileInput.current.value = "";
  }

  function removePhoto(i: number) {
    setPhotos((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function submit() {
    setError(null);
    if (!taskTypeId) return setError("Pick what you need done.");
    if (!addressValid) return setError("Enter the address where the task happens.");
    if (!zipValid) return setError("Enter a 5-digit ZIP code.");
    if (!offerValid) {
      return setError(
        Number.isFinite(offerCents) && offerCents > MAX_OFFER_CENTS
          ? `Offers can be at most ${formatCents(MAX_OFFER_CENTS)}.`
          : `Your offer must be at least ${formatCents(minimum)}.`
      );
    }
    if (!scopeAck) {
      return setError("Please confirm the task details and the prohibited-task rules.");
    }

    // Save first, so nothing is lost whatever happens next.
    saveDraft({ taskTypeId, quantity, addonIds: selectedAddonIds, address, zip, description, offer, offerEdited, scopeAck });
    await savePhotos(photos);

    if (!userId) {
      const back = `/request/new?resume=1`;
      router.push(`/sign-up?next=${encodeURIComponent(back)}`);
      return;
    }

    try {
      let paths: string[] = [];
      if (photos.length) {
        setStage("uploading");
        const todo = photos.filter((f) => !uploaded.current.has(f));
        const fresh = await uploadRequestPhotos(userId, todo);
        todo.forEach((f, i) => uploaded.current.set(f, fresh[i]));
        paths = photos.map((f) => uploaded.current.get(f)!).filter(Boolean);
      }

      setStage("posting");
      const fd = new FormData();
      fd.set("task_type_id", taskTypeId);
      fd.set("address", address.trim());
      fd.set("zip_code", zip.trim());
      if (needsQuantity) fd.set("quantity", String(quantity));
      if (description.trim()) fd.set("description", description.trim());
      for (const id of selectedAddonIds) {
        if (selectedType?.task_type_addons.some((a) => a.id === id)) fd.append("selected_addon_ids", id);
      }
      fd.set("offer", (offerCents / 100).toFixed(2));
      fd.set("scope_ack", "on");
      for (const p of paths) fd.append("photo_paths", p);

      // On success the action redirects to the new task, which clears the draft.
      const result = await createTask(undefined, fd);
      if (result?.error) {
        setError(result.error);
        setStage("idle");
      }
    } catch (e) {
      // Next's redirect is delivered as a thrown control-flow signal; let it through.
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) {
        throw e;
      }
      setError(
        e instanceof Error && e.message.includes("photo")
          ? e.message
          : "We couldn't reach Done. Check your connection and tap Post again. Everything you typed is saved."
      );
      setStage("idle");
    }
  }

  // Back from signing in: post what they already filled in.
  useEffect(() => {
    if (!resume || !restored || !userId || resumed.current) return;
    resumed.current = true;
    if (offerValid && addressValid && zipValid && taskTypeId && scopeAck) void Promise.resolve().then(submit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume, restored, userId]);

  const busy = stage !== "idle";
  const total = offerValid ? offerCents + serviceFee : null;

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(() => submit());
      }}
      className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6"
    >
      {/* 1. What */}
      <section>
        <h2 className="text-sm font-semibold text-neutral-900">What do you need done?</h2>
        {visibleCategories.length > 1 && (
          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Categories">
            {visibleCategories.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={c.id === categoryId}
                onClick={() => selectCategory(c.id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
                  c.id === categoryId
                    ? "border-ink bg-ink text-white"
                    : "border-neutral-200 text-neutral-700 hover:border-neutral-300"
                }`}
              >
                {c.icon ? `${c.icon} ` : ""}
                {c.name}
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {(selectedCategory?.task_types ?? []).map((type) => (
            <button
              key={type.id}
              type="button"
              onClick={() => selectTaskType(type.id)}
              aria-pressed={taskTypeId === type.id}
              className={`rounded-lg border px-3 py-2 text-left text-sm ${
                taskTypeId === type.id
                  ? "border-cobalt bg-cobalt-50 font-medium text-cobalt ring-1 ring-cobalt"
                  : "border-neutral-200 text-neutral-800 hover:border-neutral-300"
              }`}
            >
              {type.name}
            </button>
          ))}
        </div>
        {selectedType?.description && (
          <p className="mt-2 text-xs text-neutral-500">{selectedType.description}</p>
        )}

        {needsQuantity && (
          <div className="mt-4 flex items-center gap-3">
            <label className="text-sm text-neutral-700" htmlFor="quantity">
              {selectedType?.unit_label ? `How many ${selectedType.unit_label}s?` : "How many?"}
            </label>
            <input
              id="quantity"
              type="number"
              min={1}
              step="0.5"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-24 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {selectedType && selectedType.task_type_addons.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {selectedType.task_type_addons.map((addon) => {
              const on = selectedAddonIds.includes(addon.id);
              return (
                <button
                  key={addon.id}
                  type="button"
                  onClick={() => toggleAddon(addon.id)}
                  aria-pressed={on}
                  className={`rounded-full border px-3 py-1.5 text-xs ${
                    on ? "border-cobalt bg-cobalt-50 text-cobalt" : "border-neutral-200 text-neutral-600"
                  }`}
                >
                  {on ? "✓ " : "+ "}
                  {addon.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Details and photos */}
      <section>
        <label className="text-sm font-semibold text-neutral-900" htmlFor="description">
          Show or tell your Doer
        </label>
        <p className="text-xs text-neutral-500">
          A photo saves typing. Add up to {MAX_REQUEST_PHOTOS}. Be specific: your Doer agrees to this task and
          nothing more, and anything extra has to be agreed in the app.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {previews.map((src, i) => (
            <div key={src} className="relative h-20 w-20 overflow-hidden rounded-lg border border-neutral-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removePhoto(i)}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-xs text-white"
              >
                ✕
              </button>
            </div>
          ))}
          {photos.length < MAX_REQUEST_PHOTOS && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex h-20 w-20 flex-col items-center justify-center rounded-lg border border-dashed border-neutral-300 text-xs text-neutral-600 hover:border-neutral-400"
            >
              <span className="text-xl leading-none">＋</span>
              Add photo
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => addPhotos(e.target.files)}
          />
        </div>
        <textarea
          id="description"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={2000}
          placeholder="Anything else? Gate code, what to bring, when works (optional)"
          className="mt-3 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
      </section>

      {/* 3. Where */}
      <section>
        <h2 className="text-sm font-semibold text-neutral-900">Where?</h2>
        <div className="mt-2 grid grid-cols-3 gap-3">
          <input
            aria-label="Address"
            type="text"
            autoComplete="street-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="123 Main St, Austin"
            className="col-span-2 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
          <input
            aria-label="ZIP code"
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={5}
            value={zip}
            onChange={(e) => setZip(e.target.value.replace(/\D/g, ""))}
            placeholder="ZIP"
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
        </div>
      </section>

      {/* 4. Offer */}
      <section>
        <label className="text-sm font-semibold text-neutral-900" htmlFor="offer">
          Your offer
        </label>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-lg text-neutral-500">$</span>
          <input
            id="offer"
            type="text"
            inputMode="decimal"
            value={shownOffer}
            onChange={(e) => {
              setOffer(e.target.value);
              setOfferEdited(true);
            }}
            aria-describedby="offer-help"
            className="w-32 rounded-lg border border-neutral-300 px-3 py-2 text-lg font-semibold"
          />
          {offerEdited && dollarsToCents(offer) !== suggested && (
            <button
              type="button"
              onClick={() => {
                setOfferEdited(false);
                setOffer(dollars(suggested));
              }}
              className="rounded-full border border-neutral-200 px-3 py-1.5 text-xs text-neutral-700 hover:border-neutral-300"
            >
              Use {formatCents(suggested)}
            </button>
          )}
        </div>
        <p id="offer-help" className="mt-1 text-xs text-neutral-500">
          {market
            ? `Most people offer about ${formatCents(suggested)} for this.`
            : `A fair price for this is about ${formatCents(suggested)}.`}{" "}
          Minimum {formatCents(minimum)}. Doers accept or counter, and you choose.
        </p>
        {shownOffer !== "" && !offerValid && (
          <p className="mt-1 text-xs text-red-600">
            {Number.isFinite(offerCents) && offerCents > MAX_OFFER_CENTS
              ? `Offers can be at most ${formatCents(MAX_OFFER_CENTS)}.`
              : `Your offer must be at least ${formatCents(minimum)}.`}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between rounded-lg bg-neutral-50 px-4 py-3 text-sm">
          <span className="text-neutral-600">
            {isPlusMember
              ? "No service fee with Done Plus"
              : offerValid
                ? `Includes ${formatCents(serviceFee)} service fee`
                : "Service fee 8%"}
          </span>
          <span className="text-base font-semibold">{total !== null ? formatCents(total) : "—"}</span>
        </div>
        <p className="mt-1 text-xs text-neutral-500">
          You&apos;re only charged after you confirm the job is done.
          {!isPlusMember && (
            <>
              {" "}
              <a href="/plus" className="underline">Done Plus</a> skips the fee.
            </>
          )}
        </p>
      </section>

      <div className="space-y-2 rounded-lg border border-neutral-200 px-4 py-3">
        <label className="flex items-start gap-2 text-sm text-neutral-800">
          <input
            type="checkbox"
            name="scope_ack"
            checked={scopeAck}
            onChange={(e) => setScopeAck(e.target.checked)}
            className="mt-1"
          />
          <span>
            This task is exactly what I need done, and it isn&apos;t on Done&apos;s prohibited list. I understand only
            this task is covered, and any change must be agreed in the app.
          </span>
        </label>
        <ProhibitedTasksList />
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || !taskTypeId}
        className="w-full rounded-xl bg-cobalt px-4 py-3 text-sm font-semibold text-white hover:bg-cobalt-dark disabled:opacity-50"
      >
        {stage === "uploading"
          ? "Adding your photos…"
          : stage === "posting"
            ? "Posting…"
            : userId
              ? "Get it done"
              : "Continue to post"}
      </button>
      <p className="text-center text-xs text-neutral-400">
        {userId ? "Your request is saved on this device until it posts." : "You'll sign in next. What you typed stays saved."}
      </p>
    </form>
  );
}
