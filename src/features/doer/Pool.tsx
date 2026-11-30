import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Linking, Switch, View } from "react-native";
import { Body, Button, Card, Empty, H2, Notice, Row, Screen, Small } from "@/components/ui";
import { TaskRow, type TaskListItem } from "@/components/TaskRow";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/env";
import { useRealtime } from "@/lib/realtime";
import { ACTIVE_TASK_STATUSES } from "@/lib/shared/task-state-machine";
import { supabase } from "@/lib/supabase";

/** Checks live on the Doer website (ID check, registry search, background check). */
const openChecks = () => void Linking.openURL(`${API_URL}/doer/verify`);

const SELECT = "id, title, status, address, zip_code, price_cents, doer_payout_cents, tip_cents, currency, created_at, updated_at, task_types(name)";

/** Doer home: availability, your current job, and the open job pool. */
export function DoerHome() {
  const { userId, profile, doerProfile, refreshProfile } = useAuth();
  const [pool, setPool] = useState<TaskListItem[] | null>(null);
  const [mine, setMine] = useState<TaskListItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingAvail, setTogglingAvail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const approved = doerProfile?.status === "approved";

  const load = useCallback(async () => {
    if (!userId) return;
    const sb = supabase();
    const [{ data: mineData }, poolRes] = await Promise.all([
      sb.from("tasks").select(SELECT).eq("doer_id", userId).in("status", ACTIVE_TASK_STATUSES).order("updated_at", { ascending: false }).limit(5),
      approved
        ? sb.from("tasks").select(SELECT).eq("status", "matching").is("doer_id", null).order("created_at", { ascending: true }).limit(100)
        : Promise.resolve({ data: [] }),
    ]);
    setMine((mineData as unknown as TaskListItem[]) ?? []);
    setPool((poolRes.data as unknown as TaskListItem[]) ?? []);
  }, [userId, approved]);

  useEffect(() => {
    void load();
  }, [load]);
  // The pool changes whenever any task enters or leaves "matching"; RLS limits what we see.
  useRealtime("pool", [{ table: "tasks" }], load, approved);
  useRealtime("mine", [{ table: "tasks", filter: `doer_id=eq.${userId}` }], load, !!userId);

  async function toggleAvailability(next: boolean) {
    setTogglingAvail(true);
    setError(null);
    const r = await callAction("set-availability", { isAvailable: next });
    if (r.error) setError(r.error);
    await refreshProfile();
    setTogglingAvail(false);
  }

  const firstName = profile?.full_name?.split(" ")[0];

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await Promise.all([load(), refreshProfile()]);
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: firstName ? `Hi, ${firstName}` : "Jobs", headerLargeTitle: true, headerShown: true }} />

      {!doerProfile && (
        <Card>
          <H2>Become a Doer</H2>
          <Body muted>Free to start. Apply, verify your ID with a quick selfie, and pick up paid jobs near you once you&apos;re approved.</Body>
          <Button title="Apply to be a Doer" onPress={() => router.push("/apply")} />
        </Card>
      )}
      {doerProfile && !approved && (
        <Notice tone="warn">
          {doerProfile.status === "pending"
            ? "Your application is in review. You'll get an alert the moment you're approved."
            : `Your Doer account is ${doerProfile.status}.${doerProfile.suspended_reason ? ` ${doerProfile.suspended_reason}` : ""}`}
        </Notice>
      )}
      {doerProfile?.status === "pending" && !doerProfile.identity_verified && (
        <Button title="Verify my ID (free)" kind="secondary" onPress={openChecks} />
      )}
      {approved && doerProfile?.background_check_status !== "clear" && (
        <Card>
          <Small>
            Until your full background check clears, you can take every job except in-home jobs and jobs with kids,
            seniors, pets left alone, or driving people. The check is paid from your first payouts.
          </Small>
          <Button title="See your checks" kind="secondary" onPress={openChecks} />
        </Card>
      )}

      {approved && (
        <Card>
          <Row style={{ justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <H2>{doerProfile?.is_available ? "You're available" : "You're offline"}</H2>
              <Small>{doerProfile?.is_available ? "You'll be alerted when new jobs post." : "Go available to get alerts for new jobs."}</Small>
            </View>
            <Switch value={!!doerProfile?.is_available} onValueChange={toggleAvailability} disabled={togglingAvail} accessibilityLabel="Available for jobs" />
          </Row>
          {error && <Notice tone="error">{error}</Notice>}
        </Card>
      )}

      {mine.length > 0 && (
        <>
          <H2>Your current jobs</H2>
          {mine.map((t) => (
            <TaskRow key={t.id} task={t} doerView />
          ))}
        </>
      )}

      {approved && (
        <>
          <H2>Open jobs</H2>
          {pool?.length === 0 && <Empty title="No open jobs right now" body="New jobs show up here the moment they're posted. Pull down to refresh." />}
          {pool?.map((t) => (
            <TaskRow key={t.id} task={t} doerView />
          ))}
        </>
      )}
    </Screen>
  );
}
