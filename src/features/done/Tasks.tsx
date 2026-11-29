import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Empty, Screen } from "@/components/ui";
import { TaskRow, type TaskListItem } from "@/components/TaskRow";
import { useAuth } from "@/lib/auth";
import { useRealtime } from "@/lib/realtime";
import { ACTIVE_TASK_STATUSES } from "@/lib/shared/task-state-machine";
import { supabase } from "@/lib/supabase";
import { usePalette } from "@/lib/theme";

/** Shared list for Done ("Tasks") and Doer ("My jobs"). */
export function TaskList({ role }: { role: "requester" | "doer" }) {
  const c = usePalette();
  const { userId } = useAuth();
  const [tab, setTab] = useState<"active" | "past">("active");
  const [tasks, setTasks] = useState<TaskListItem[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const col = role === "doer" ? "doer_id" : "requester_id";

  const load = useCallback(async () => {
    if (!userId) return;
    let q = supabase()
      .from("tasks")
      .select("id, title, status, address, zip_code, price_cents, doer_payout_cents, tip_cents, currency, created_at, updated_at, task_types(name)")
      .eq(col, userId)
      .order("updated_at", { ascending: false })
      .limit(100);
    q = tab === "active" ? q.in("status", ACTIVE_TASK_STATUSES) : q.not("status", "in", `(${ACTIVE_TASK_STATUSES.join(",")})`);
    const { data } = await q;
    setTasks((data as unknown as TaskListItem[]) ?? []);
  }, [userId, tab, col]);

  useEffect(() => {
    void load();
  }, [load]);
  useRealtime(`list-${role}`, [{ table: "tasks", filter: `${col}=eq.${userId}` }], load, !!userId);

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: role === "doer" ? "My jobs" : "Tasks", headerLargeTitle: true, headerShown: true }} />
      <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 10, padding: 3 }}>
        {(["active", "past"] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: "center", backgroundColor: tab === t ? c.surface : "transparent" }}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
          >
            <Text style={{ fontWeight: "600", color: tab === t ? c.text : c.muted }}>{t === "active" ? "Active" : "Past"}</Text>
          </Pressable>
        ))}
      </View>
      {tasks?.length === 0 && (
        <Empty
          title={tab === "active" ? "Nothing in progress" : "No past tasks yet"}
          body={
            role === "doer"
              ? "Accept an open job and it shows up here."
              : "Request something from Home and track it here, live."
          }
        />
      )}
      {tasks?.map((t) => <TaskRow key={t.id} task={t} doerView={role === "doer"} />)}
    </Screen>
  );
}
