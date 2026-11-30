import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Body, Button, Card, ErrorText, Field, H2, KV, Row, Small } from "@/components/ui";
import { formatCents } from "@/lib/format";
import { useRealtime } from "@/lib/realtime";
import { dollarsToCents, estimateServiceFeeCents, MAX_COUNTER_ROUNDS, splitFee } from "@/lib/shared/pricing";
import type { TaskOffer } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";

/**
 * Offers and counter-offers on a name-your-price task (0018), for the
 * phone apps. Every rule lives in the database functions; these calls run
 * as the signed-in user and show the function's own plain-language error.
 */

const STATUS_TEXT: Record<TaskOffer["status"], string> = {
  pending: "Waiting",
  accepted: "Accepted",
  declined: "Declined",
  countered: "Countered",
  withdrawn: "Withdrawn",
  expired: "Closed",
};

async function rpc(fn: string, args: Record<string, unknown>): Promise<string | null> {
  const { error } = await supabase().rpc(fn, args);
  return error ? error.message || "Something went wrong. Please try again." : null;
}

function useOffers(taskId: string, onTaskChange: () => void) {
  const [offers, setOffers] = useState<TaskOffer[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase().rpc("list_task_offers", { p_task_id: taskId });
    setOffers((data as TaskOffer[] | null) ?? []);
  }, [taskId]);
  useEffect(() => {
    void load();
  }, [load]);
  useRealtime(`offers-${taskId}`, [{ table: "task_offers", filter: `task_id=eq.${taskId}` }], () => {
    void load();
    onTaskChange();
  });
  return { offers, reload: load };
}

function AmountForm({
  label,
  submitTitle,
  onSubmit,
  withNote,
  preview,
}: {
  label: string;
  submitTitle: string;
  onSubmit: (cents: number, note: string | null) => Promise<string | null>;
  withNote?: boolean;
  preview?: (cents: number) => string | null;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cents = dollarsToCents(amount);
  const hint = Number.isFinite(cents) && preview ? preview(cents) : null;
  return (
    <View style={{ gap: 8 }}>
      <Field label={label} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
      {hint ? <Small>{hint}</Small> : null}
      {withNote && <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} />}
      <ErrorText>{error}</ErrorText>
      <Button
        title={submitTitle}
        kind="secondary"
        loading={busy}
        onPress={async () => {
          if (!Number.isFinite(cents)) return setError("Enter an amount in dollars, like 45 or 45.50.");
          setBusy(true);
          setError(null);
          const err = await onSubmit(cents, note.trim() || null);
          setBusy(false);
          if (err) setError(err);
          else {
            setAmount("");
            setNote("");
          }
        }}
      />
    </View>
  );
}

/** Customer: their offer (raise it while waiting) and each Doer's counter. */
export function CustomerOffers({
  taskId,
  offerCents,
  canNegotiate,
  canRaise,
  isPlus,
  onChange,
}: {
  taskId: string;
  offerCents: number;
  canNegotiate: boolean;
  canRaise: boolean;
  isPlus: boolean;
  onChange: () => void;
}) {
  const { offers, reload } = useOffers(taskId, onChange);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [raising, setRaising] = useState(false);
  const [counterFor, setCounterFor] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<string | null>) {
    setBusy(key);
    setError(null);
    const err = await fn();
    setBusy(null);
    if (err) setError(err);
    await reload();
    onChange();
  }

  const threads = new Map<string, TaskOffer[]>();
  for (const o of offers) threads.set(o.doer_id, [...(threads.get(o.doer_id) ?? []), o]);

  return (
    <Card>
      <KV k="Your offer" v={formatCents(offerCents)} />
      {canRaise &&
        (raising ? (
          <AmountForm
            label={`New offer, more than ${formatCents(offerCents)} ($)`}
            submitTitle="Update offer"
            onSubmit={async (cents) => {
              const err = await rpc("raise_task_offer", { p_task_id: taskId, p_amount_cents: cents });
              if (!err) {
                setRaising(false);
                onChange();
              }
              return err;
            }}
          />
        ) : (
          <Button title="Raise my offer" kind="ghost" onPress={() => setRaising(true)} />
        ))}
      {threads.size === 0 && canNegotiate && (
        <Small>Doers can accept your offer or send a counter-offer. Counter-offers show up here.</Small>
      )}
      {[...threads.entries()].map(([doerId, list]) => {
        const name = list[0].doer_name ?? "A Doer";
        const pending = list.find((o) => o.status === "pending");
        return (
          <View key={doerId} style={{ gap: 6, paddingTop: 8 }}>
            <H2>{name}</H2>
            {list.map((o) => (
              <Row key={o.id} style={{ justifyContent: "space-between" }}>
                <Body style={{ flex: 1 }}>
                  {o.from_role === "doer" ? `${name} asked ` : "You countered "}
                  {formatCents(o.amount_cents)}
                  {o.message ? ` · "${o.message}"` : ""}
                </Body>
                <Small>{STATUS_TEXT[o.status]}</Small>
              </Row>
            ))}
            {canNegotiate && pending?.from_role === "doer" && (
              <>
                <Small>
                  {isPlus
                    ? "No service fee with Done Plus."
                    : `Plus a ${formatCents(estimateServiceFeeCents(pending.amount_cents, false))} service fee.`}{" "}
                  You pay only after the job is done.
                </Small>
                <Button
                  title={`Accept ${formatCents(pending.amount_cents)}`}
                  loading={busy === `a${pending.id}`}
                  onPress={() => run(`a${pending.id}`, () => rpc("accept_task_offer", { p_offer_id: pending.id }))}
                />
                {counterFor === doerId ? (
                  <AmountForm
                    label={`Your counter, ${formatCents(offerCents + 1)} to ${formatCents(pending.amount_cents - 1)} ($)`}
                    submitTitle="Send counter"
                    withNote
                    onSubmit={async (cents, note) => {
                      const err = await rpc("make_task_offer", {
                        p_task_id: taskId,
                        p_amount_cents: cents,
                        p_message: note,
                        p_doer_id: doerId,
                      });
                      if (!err) {
                        setCounterFor(null);
                        await reload();
                      }
                      return err;
                    }}
                  />
                ) : (
                  <Button title="Counter" kind="secondary" onPress={() => setCounterFor(doerId)} />
                )}
                <Button
                  title="Decline"
                  kind="ghost"
                  loading={busy === `d${pending.id}`}
                  onPress={() => run(`d${pending.id}`, () => rpc("decline_task_offer", { p_offer_id: pending.id }))}
                />
              </>
            )}
            {canNegotiate && pending?.from_role === "customer" && (
              <Button
                title={`Withdraw (waiting for ${name})`}
                kind="ghost"
                loading={busy === `w${pending.id}`}
                onPress={() => run(`w${pending.id}`, () => rpc("decline_task_offer", { p_offer_id: pending.id }))}
              />
            )}
          </View>
        );
      })}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

/** Doer: the customer's offer, their own counters and the customer's answers. */
export function DoerOffers({
  taskId,
  userId,
  offerCents,
  canNegotiate,
  requesterName,
  onChange,
}: {
  taskId: string;
  userId: string;
  offerCents: number;
  canNegotiate: boolean;
  requesterName: string;
  onChange: () => void;
}) {
  const { offers: all, reload } = useOffers(taskId, onChange);
  const offers = all.filter((o) => o.doer_id === userId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [countering, setCountering] = useState(false);
  const pending = offers.find((o) => o.status === "pending");
  const myCounters = offers.filter((o) => o.from_role === "doer").length;
  const lastCustomer = [...offers].reverse().find((o) => o.from_role === "customer");
  const floor = Math.max(offerCents, lastCustomer?.amount_cents ?? 0) + 1;
  const canCounter = canNegotiate && myCounters < MAX_COUNTER_ROUNDS && pending?.from_role !== "doer";

  async function run(key: string, fn: () => Promise<string | null>) {
    setBusy(key);
    setError(null);
    const err = await fn();
    setBusy(null);
    if (err) setError(err);
    await reload();
    onChange();
  }

  return (
    <Card>
      <KV k={`${requesterName}'s offer`} v={`${formatCents(offerCents)} (you get ${formatCents(splitFee(offerCents).doerPayoutCents)})`} />
      {offers.map((o) => (
        <Row key={o.id} style={{ justifyContent: "space-between" }}>
          <Body style={{ flex: 1 }}>
            {o.from_role === "doer" ? "You asked " : `${requesterName} countered `}
            {formatCents(o.amount_cents)}
            {o.message ? ` · "${o.message}"` : ""}
          </Body>
          <Small>{STATUS_TEXT[o.status]}</Small>
        </Row>
      ))}
      {canNegotiate && pending?.from_role === "doer" && (
        <Button
          title={`Withdraw (waiting for ${requesterName})`}
          kind="ghost"
          loading={busy === "w"}
          onPress={() => run("w", () => rpc("decline_task_offer", { p_offer_id: pending.id }))}
        />
      )}
      {canNegotiate && pending?.from_role === "customer" && (
        <>
          <Button
            title={`Accept ${formatCents(pending.amount_cents)}`}
            loading={busy === "a"}
            onPress={() => run("a", () => rpc("accept_task_offer", { p_offer_id: pending.id }))}
          />
          <Button
            title="Decline"
            kind="ghost"
            loading={busy === "d"}
            onPress={() => run("d", () => rpc("decline_task_offer", { p_offer_id: pending.id }))}
          />
        </>
      )}
      {canCounter &&
        (countering ? (
          <AmountForm
            label={`Your price, at least ${formatCents(floor)} ($)`}
            submitTitle="Send counter-offer"
            withNote
            preview={(c) => (c >= floor ? `You'd get ${formatCents(splitFee(c).doerPayoutCents)} after Done's 15% fee.` : null)}
            onSubmit={async (cents, note) => {
              const err = await rpc("make_task_offer", { p_task_id: taskId, p_amount_cents: cents, p_message: note });
              if (!err) {
                setCountering(false);
                await reload();
              }
              return err;
            }}
          />
        ) : (
          <Button title="Send a counter-offer" kind="secondary" onPress={() => setCountering(true)} />
        ))}
      {canNegotiate && myCounters >= MAX_COUNTER_ROUNDS && !pending && (
        <Small>You&apos;ve used all {MAX_COUNTER_ROUNDS} counter-offers. You can still accept the offer.</Small>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
