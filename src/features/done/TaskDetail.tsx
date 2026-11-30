import * as WebBrowser from "expo-web-browser";
import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { confirmAsk, showAlert, Body, Button, Card, Empty, ErrorText, Field, H1, H2, KV, Loading, Notice, Row, Screen, Small, StatusBadge } from "@/components/ui";
import { LiveTracker } from "@/components/LiveTracker";
import { CompletionPhoto, Messages, Timeline } from "@/features/shared/TaskParts";
import { CustomerOffers } from "@/features/shared/Offers";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCents } from "@/lib/format";
import { useRealtime } from "@/lib/realtime";
import { formatChargeBreakdown, totalChargeCents } from "@/lib/shared/pricing";
import type { Payment, Review, Task, TaskType } from "@/lib/shared/database.types";
import { PROMO_LOCKED_STATUSES, type TaskStatus } from "@/lib/shared/task-state-machine";
import { supabase } from "@/lib/supabase";
import { BRAND } from "@/lib/theme";
import { RequestPhotos } from "@/components/RequestPhotos";

type FullTask = Task & { task_types: TaskType | null; doer: { full_name: string | null } | null };

const CANCELLABLE: TaskStatus[] = ["requested", "matching", "quoted", "accepted", "scheduled", "en_route", "arrived"];

export function DoneTaskDetail({ id }: { id: string }) {
  const { userId } = useAuth();
  const [task, setTask] = useState<FullTask | null | undefined>(undefined);
  const [payment, setPayment] = useState<Pick<Payment, "status" | "failure_message"> | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [notice, setNotice] = useState<{ tone: "warn" | "success" | "error"; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data } = await sb
      .from("tasks")
      .select("*, task_types(*), doer:profiles!tasks_doer_id_fkey(full_name)")
      .eq("id", id)
      .maybeSingle();
    const t = data as FullTask | null;
    setTask(t && t.requester_id === userId ? t : null);
    if (!t) return;
    const [{ data: pay }, { data: rev }] = await Promise.all([
      t.status === "payout_pending"
        ? sb.from("payments").select("status, failure_message").eq("task_id", id).maybeSingle()
        : Promise.resolve({ data: null }),
      sb.from("reviews").select("*").eq("task_id", id).eq("rater_id", userId ?? "").maybeSingle(),
    ]);
    setPayment(pay as typeof payment);
    setReview(rev as Review | null);
  }, [id, userId]);

  useEffect(() => {
    void load();
  }, [load]);
  useRealtime(`task-${id}`, [{ table: "tasks", filter: `id=eq.${id}` }, { table: "payments", filter: `task_id=eq.${id}` }], load);

  /** Confirm & pay / Pay now both end in a redirect: a Stripe checkout, or back to the task with a flag. */
  async function pay(action: "confirm-and-pay" | "retry-payment") {
    setNotice(null);
    const r = await callAction(action, { taskId: id });
    if (r.error) return setNotice({ tone: "error", text: r.error });
    const to = r.redirect ?? "";
    if (/^https:\/\/checkout\.stripe\.com\//.test(to)) {
      await WebBrowser.openBrowserAsync(to, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
    } else if (to.includes("paid=1")) {
      setNotice({ tone: "success", text: "Payment received, thank you. Your Doer will be paid out shortly." });
    } else if (to.includes("payment_open=1")) {
      setNotice({ tone: "warn", text: "Your last checkout is still open. Finish it, or try Pay now again in about half an hour." });
    } else if (to.includes("payment_error=1")) {
      setNotice({ tone: "warn", text: "This task is confirmed, but the payment couldn't start just now. Please try Pay now again." });
    }
    await load();
  }

  if (task === undefined) return <Loading />;
  if (task === null)
    return (
      <Screen>
        <Empty title="Task not found" body="It may have been removed, or it belongs to another account." />
      </Screen>
    );

  const needsPayment = task.status === "payout_pending" && payment?.status !== "succeeded";

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: "", headerShown: true }} />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <View style={{ gap: 6 }}>
        <H1>{task.task_types?.name ?? task.title}</H1>
        <Row>
          <StatusBadge status={task.status} />
        </Row>
        <Small>{task.address}</Small>
      </View>

      <LiveTracker status={task.status} />

      <Card>
        <KV
          k="Total"
          v={formatChargeBreakdown(task.price_cents, task.tip_cents, task.currency, task.discount_cents, {
            serviceFeeCents: task.service_fee_cents ?? 0,
            creditCents: task.credit_applied_cents ?? 0,
          })}
        />
        <KV k="Doer" v={task.doer?.full_name ?? "Finding a Doer…"} />
        {task.quantity != null && task.task_types?.unit_label ? (
          <KV k="Quantity" v={`${task.quantity} ${task.task_types.unit_label}${task.quantity === 1 ? "" : "s"}`} />
        ) : null}
      </Card>

      {task.offer_cents != null && ["matching", "expired"].includes(task.status) && !task.doer_id && (
        <CustomerOffers
          taskId={task.id}
          offerCents={task.offer_cents}
          canNegotiate={task.status === "matching"}
          canRaise
          isPlus={task.is_plus}
          onChange={() => void load()}
        />
      )}

      <RequestPhotos paths={task.request_photo_paths} />
      {task.description ? (
        <Card>
          <Body>{task.description}</Body>
        </Card>
      ) : null}

      {!PROMO_LOCKED_STATUSES.includes(task.status) && <PromoBox task={task} onDone={load} />}

      <CompletionPhoto path={task.completion_photo_url} note={task.completion_note} />

      {needsPayment && (
        <Card>
          {payment?.status === "failed" && (
            <Notice tone="error">Your last payment didn&apos;t go through{payment.failure_message ? `: ${payment.failure_message}` : "."}</Notice>
          )}
          <AsyncButton title="Pay now" onPress={() => pay("retry-payment")} />
        </Card>
      )}

      {task.status === "completed" && (
        <>
          <TipBox task={task} onDone={load} />
          <AsyncButton title={`Confirm & pay ${formatCents(
            totalChargeCents(task.price_cents, task.tip_cents, task.discount_cents, {
              serviceFeeCents: task.service_fee_cents ?? 0,
              creditCents: task.credit_applied_cents ?? 0,
            }),
            task.currency
          )}`} onPress={() => pay("confirm-and-pay")} />
          <ReportProblem taskId={id} onDone={load} />
        </>
      )}

      {task.status === "payout_completed" && !review && <RateDoer taskId={id} onDone={load} />}
      {review && (
        <Notice tone="success">
          You rated this Doer {review.rating}/5.{review.comment ? ` "${review.comment}"` : ""}
        </Notice>
      )}

      {CANCELLABLE.includes(task.status) && <CancelTask taskId={id} onDone={load} />}

      {task.doer_id && userId && <Messages taskId={id} userId={userId} otherName={task.doer?.full_name?.split(" ")[0] ?? "your Doer"} />}

      <Timeline taskId={id} refreshKey={task.status} />
    </Screen>
  );
}

function AsyncButton({ title, onPress, kind }: { title: string; onPress: () => Promise<unknown>; kind?: "primary" | "secondary" | "danger" | "ghost" }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      title={title}
      kind={kind}
      loading={busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}

function PromoBox({ task, onDone }: { task: FullTask; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (task.promo_code) {
    return (
      <Card>
        <Body>
          Promo {task.promo_code} saves you {formatCents(task.discount_cents, task.currency)}.
        </Body>
        <AsyncButton
          title="Remove promo"
          kind="ghost"
          onPress={async () => {
            const r = await callAction("remove-promo", { taskId: task.id });
            setError(r.error ?? null);
            onDone();
          }}
        />
        {error && <ErrorText>{error}</ErrorText>}
      </Card>
    );
  }
  return (
    <Card>
      <Field label="Promo code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} placeholder="Optional" />
      {error && <ErrorText>{error}</ErrorText>}
      {code.trim() ? (
        <AsyncButton
          title="Apply"
          kind="secondary"
          onPress={async () => {
            const r = await callAction("apply-promo", { taskId: task.id, fields: { promo_code: code.trim() } });
            setError(r.error ?? null);
            if (!r.error) setCode("");
            onDone();
          }}
        />
      ) : null}
    </Card>
  );
}

function TipBox({ task, onDone }: { task: FullTask; onDone: () => void }) {
  const [tip, setTip] = useState(task.tip_cents > 0 ? (task.tip_cents / 100).toFixed(2) : "");
  const [error, setError] = useState<string | null>(null);
  const presets = [0, 5, 10, 20];
  async function save(value: string) {
    const r = await callAction("set-tip", { taskId: task.id, fields: { tip_dollars: value } });
    setError(r.error ?? null);
    onDone();
  }
  return (
    <Card>
      <H2>{task.tip_cents > 0 ? "Update your tip" : "Add a tip (optional)"}</H2>
      <Small>100% of the tip goes to your Doer.</Small>
      <Row style={{ flexWrap: "wrap" }}>
        {presets.map((p) => (
          <Chip
            key={p}
            label={p === 0 ? "No tip" : `$${p}`}
            selected={Math.round(Number(tip || 0) * 100) === p * 100}
            onPress={() => {
              const v = p === 0 ? "0" : p.toFixed(2);
              setTip(p === 0 ? "" : v);
              void save(v);
            }}
          />
        ))}
      </Row>
      <Field label="Custom amount ($)" value={tip} onChangeText={setTip} keyboardType="decimal-pad" placeholder="0.00" />
      <AsyncButton title="Save tip" kind="secondary" onPress={() => save(tip || "0")} />
      {error && <ErrorText>{error}</ErrorText>}
    </Card>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected ? BRAND.cobalt : "#C9CED6",
        backgroundColor: selected ? BRAND.cobalt : "transparent",
      }}
    >
      <Text style={{ color: selected ? "#fff" : undefined, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

function ReportProblem({ taskId, onDone }: { taskId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!open) return <Button title="Something's wrong" kind="secondary" onPress={() => setOpen(true)} />;
  return (
    <Card>
      <Field label="What went wrong?" value={reason} onChangeText={setReason} multiline placeholder="Tell us what isn't right" />
      {error && <ErrorText>{error}</ErrorText>}
      <AsyncButton
        title="Report problem"
        kind="danger"
        onPress={async () => {
          const r = await callAction("report-problem", { taskId, fields: { reason } });
          if (r.error) return setError(r.error);
          setOpen(false);
          onDone();
        }}
      />
      <Button title="Never mind" kind="ghost" onPress={() => setOpen(false)} />
    </Card>
  );
}

function RateDoer({ taskId, onDone }: { taskId: string; onDone: () => void }) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Card>
      <H2>Rate your Doer</H2>
      <Row>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(n)} accessibilityRole="button" accessibilityLabel={`${n} star${n === 1 ? "" : "s"}`} hitSlop={6}>
            <Text style={{ fontSize: 30, color: n <= rating ? BRAND.amber : "#C9CED6" }}>★</Text>
          </Pressable>
        ))}
      </Row>
      <Field value={comment} onChangeText={setComment} placeholder="Leave a comment (optional)" multiline maxLength={2000} />
      {error && <ErrorText>{error}</ErrorText>}
      <AsyncButton
        title="Submit rating"
        onPress={async () => {
          const r = await callAction("rate-doer", { taskId, fields: { rating: String(rating), comment } });
          if (r.error) return setError(r.error);
          onDone();
        }}
      />
    </Card>
  );
}

export function CancelTask({ taskId, onDone }: { taskId: string; onDone: () => void }) {
  return (
    <Button
      title="Cancel task"
      kind="ghost"
      onPress={async () => {
        if (!(await confirmAsk("Cancel this task?", "This can't be undone.", "Cancel task"))) return;
        const r = await callAction("cancel-task", { taskId, fields: { reason: "" } });
        if (r.error) showAlert("Couldn't cancel", r.error);
        onDone();
      }}
    />
  );
}
