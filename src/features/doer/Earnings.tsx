import * as WebBrowser from "expo-web-browser";
import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Body, Button, Card, Divider, H1, H2, Notice, Row, Screen, Small } from "@/components/ui";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCents, shortDateTime } from "@/lib/format";
import { totalDoerPayoutCents } from "@/lib/shared/pricing";
import type { DoerStripeAccount } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";

type Paid = { id: string; task_id: string; amount_cents: number; currency: string; created_at: string; tasks: { title: string; task_types: { name: string } | null } | null };
type Pending = { id: string; title: string; doer_payout_cents: number; tip_cents: number; currency: string };
type Rev = { id: string; rating: number; comment: string | null; created_at: string; tasks: { title: string } | null };

export function Earnings() {
  const { userId, doerProfile } = useAuth();
  const [paid, setPaid] = useState<Paid[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [reviews, setReviews] = useState<Rev[]>([]);
  const [account, setAccount] = useState<DoerStripeAccount | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const sb = supabase();
    const [p, q, r, a] = await Promise.all([
      sb.from("payouts").select("*, tasks(title, task_types(name))").eq("doer_id", userId).eq("status", "paid").order("created_at", { ascending: false }),
      sb.from("tasks").select("id, title, doer_payout_cents, tip_cents, currency, status").eq("doer_id", userId).in("status", ["completed", "payout_pending"]),
      sb.from("reviews").select("*, tasks(title)").eq("ratee_id", userId).order("created_at", { ascending: false }).limit(20),
      sb.from("doer_stripe_accounts").select("*").eq("user_id", userId).maybeSingle(),
    ]);
    setPaid((p.data as Paid[]) ?? []);
    setPending((q.data as Pending[]) ?? []);
    setReviews((r.data as Rev[]) ?? []);
    setAccount((a.data as DoerStripeAccount | null) ?? null);
  }, [userId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function setupPayouts() {
    setBusy(true);
    setError(null);
    const r = await callAction("start-payouts-setup");
    setBusy(false);
    if (r.error) return setError(r.error);
    if (r.redirect && /^https:\/\/connect\.stripe\.com\//.test(r.redirect)) {
      await WebBrowser.openBrowserAsync(r.redirect, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });
      await load();
    } else {
      setError("Payout setup isn't available right now. Please try again later.");
    }
  }

  const totalPaid = paid.reduce((s, p) => s + p.amount_cents, 0);
  const totalPending = pending.reduce((s, t) => s + totalDoerPayoutCents(t.doer_payout_cents, t.tip_cents), 0);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: "Earnings", headerLargeTitle: true, headerShown: true }} />
      <Row>
        <Card style={{ flex: 1 }}>
          <Small>Paid out</Small>
          <H1>{formatCents(totalPaid)}</H1>
        </Card>
        <Card style={{ flex: 1 }}>
          <Small>Pending</Small>
          <H1>{formatCents(totalPending)}</H1>
        </Card>
      </Row>
      <Small>Includes 100% of tips. Pending is waiting on the Requester to confirm and pay.</Small>

      <Card>
        <H2>Payouts</H2>
        {account?.payouts_enabled ? (
          <Body muted>Payouts are on. Money goes to your bank through Stripe.</Body>
        ) : (
          <>
            <Body muted>Connect a bank account with Stripe so you can get paid.</Body>
            <Button title={account ? "Finish payout setup" : "Set up payouts"} onPress={setupPayouts} loading={busy} />
          </>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </Card>

      {doerProfile && doerProfile.rating_count > 0 && (
        <Card>
          <Body>
            ★ {doerProfile.rating_avg?.toFixed(1)} average over {doerProfile.rating_count} {doerProfile.rating_count === 1 ? "review" : "reviews"}
          </Body>
        </Card>
      )}

      <H2>Payout history</H2>
      {paid.length === 0 ? (
        <Small>No payouts yet.</Small>
      ) : (
        <Card>
          {paid.map((p, i) => (
            <View key={p.id}>
              {i > 0 && <Divider />}
              <Row style={{ justifyContent: "space-between", paddingVertical: 4 }}>
                <View style={{ flex: 1 }}>
                  <Body onPress={() => router.push(`/task/${p.task_id}`)}>{p.tasks?.task_types?.name ?? p.tasks?.title ?? "Task"}</Body>
                  <Small>{shortDateTime(p.created_at)}</Small>
                </View>
                <Body>{formatCents(p.amount_cents, p.currency)}</Body>
              </Row>
            </View>
          ))}
        </Card>
      )}

      <H2>Reviews</H2>
      {reviews.length === 0 ? (
        <Small>No reviews yet.</Small>
      ) : (
        reviews.map((r) => (
          <Card key={r.id}>
            <Row style={{ justifyContent: "space-between" }}>
              <Body>{"★".repeat(r.rating)}</Body>
              <Small>{shortDateTime(r.created_at)}</Small>
            </Row>
            {r.tasks?.title ? <Small>{r.tasks.title}</Small> : null}
            {r.comment ? <Body>{r.comment}</Body> : null}
          </Card>
        ))
      )}
    </Screen>
  );
}
