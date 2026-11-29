import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Body, Card, H2, Row, Screen, Small } from "@/components/ui";
import { TaskRow, type TaskListItem } from "@/components/TaskRow";
import { useAuth } from "@/lib/auth";
import { useRealtime } from "@/lib/realtime";
import { ACTIVE_TASK_STATUSES } from "@/lib/shared/task-state-machine";
import type { Category } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";
import { usePalette } from "@/lib/theme";

export function DoneHome() {
  const c = usePalette();
  const { userId, profile } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [active, setActive] = useState<TaskListItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const sb = supabase();
    const [{ data: cats }, { data: tasks }] = await Promise.all([
      sb.from("categories").select("*").eq("active", true).order("sort_order"),
      sb
        .from("tasks")
        .select("id, title, status, address, price_cents, currency, created_at, updated_at, task_types(name)")
        .eq("requester_id", userId)
        .in("status", ACTIVE_TASK_STATUSES)
        .order("updated_at", { ascending: false })
        .limit(5),
    ]);
    setCategories((cats as Category[]) ?? []);
    setActive((tasks as unknown as TaskListItem[]) ?? []);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);
  useRealtime("home", [{ table: "tasks", filter: `requester_id=eq.${userId}` }], load, !!userId);

  const first = profile?.full_name?.split(" ")[0];

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: "Home", headerLargeTitle: true, headerShown: true }} />
      <View style={{ gap: 4, marginBottom: 4 }}>
        <Text style={{ fontSize: 28, fontWeight: "800", color: c.text, letterSpacing: -0.6 }}>
          {first ? `What needs doing, ${first}?` : "What needs doing?"}
        </Text>
        <Body muted>Pick a category. A vetted Doer takes it from there.</Body>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {categories.map((cat) => (
          <Card key={cat.id} style={{ width: "47.8%", minHeight: 120 }} onPress={() => router.push(`/category/${cat.id}`)}>
            <Text style={{ fontSize: 30 }}>{cat.icon ?? "✅"}</Text>
            <Body style={{ fontWeight: "700" }}>{cat.name}</Body>
            {cat.description ? <Small>{cat.description}</Small> : null}
          </Card>
        ))}
      </View>

      {active.length > 0 && (
        <View style={{ gap: 10, marginTop: 8 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <H2>In progress</H2>
            <Text onPress={() => router.push("/tasks")} style={{ color: c.accent, fontWeight: "600" }}>
              See all
            </Text>
          </Row>
          {active.map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        </View>
      )}
    </Screen>
  );
}
