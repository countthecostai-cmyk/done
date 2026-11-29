import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Body, Button, Card, Empty, Row, Screen, Small } from "@/components/ui";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { useRealtime } from "@/lib/realtime";
import type { NotificationRow } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";
import { usePalette } from "@/lib/theme";

export function Alerts() {
  const c = usePalette();
  const { userId } = useAuth();
  const [rows, setRows] = useState<NotificationRow[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase().from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
    setRows((data as NotificationRow[]) ?? []);
  }, [userId]);
  useEffect(() => {
    void load();
  }, [load]);
  useRealtime("alerts", [{ table: "notifications", filter: `user_id=eq.${userId}` }], load, !!userId);

  const unread = rows?.filter((r) => !r.read_at).length ?? 0;

  async function open(n: NotificationRow) {
    if (!n.read_at) {
      setRows((rs) => rs?.map((r) => (r.id === n.id ? { ...r, read_at: new Date().toISOString() } : r)) ?? null);
      void callAction("mark-notification-read", { id: n.id });
    }
    const taskId = typeof n.data?.task_id === "string" ? n.data.task_id : null;
    if (taskId) router.push(`/task/${taskId}`);
  }

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: "Alerts", headerLargeTitle: true, headerShown: true }} />
      {unread > 0 && (
        <Button
          title={`Mark all ${unread} as read`}
          kind="ghost"
          onPress={async () => {
            await callAction("mark-all-notifications-read");
            await load();
          }}
        />
      )}
      {rows?.length === 0 && <Empty title="You're all caught up" body="Updates on your tasks show up here and as alerts on your phone." />}
      {rows?.map((n) => (
        <Pressable key={n.id} onPress={() => open(n)} accessibilityRole="button">
          <Card>
            <Row style={{ alignItems: "flex-start" }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: n.read_at ? "transparent" : c.accent }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Body style={{ fontWeight: n.read_at ? "400" : "600" }}>{n.title}</Body>
                {n.body ? <Small>{n.body}</Small> : null}
                <Small>{timeAgo(n.created_at)}</Small>
              </View>
            </Row>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
