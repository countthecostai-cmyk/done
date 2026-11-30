import { router, Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ImageBackground, Pressable, Text, View } from "react-native";
import { Body, Card, H2, Row, Screen, Small, tap } from "@/components/ui";
import { CATEGORY_PHOTOS, HERO_PHOTO, unsplashUrl } from "@/lib/photos";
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

      <ImageBackground
        source={{ uri: unsplashUrl(HERO_PHOTO.photo, 900) }}
        accessibilityLabel={HERO_PHOTO.alt}
        style={{ height: 150, borderRadius: 20, overflow: "hidden", justifyContent: "flex-end" }}
        imageStyle={{ borderRadius: 20 }}
      >
        <View style={{ padding: 14, backgroundColor: "rgba(14,17,22,0.55)" }}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>Local Doers, real jobs.</Text>
          <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 12 }}>
            Your Doer is only paid once the job is done.
          </Text>
        </View>
      </ImageBackground>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {categories.map((cat) => {
          const photo = CATEGORY_PHOTOS[cat.slug];
          if (!photo) {
            return (
              <Card key={cat.id} style={{ width: "47.8%", minHeight: 120 }} onPress={() => router.push(`/category/${cat.id}`)}>
                <Text style={{ fontSize: 30 }}>{cat.icon ?? "✅"}</Text>
                <Body style={{ fontWeight: "700" }}>{cat.name}</Body>
                {cat.description ? <Small>{cat.description}</Small> : null}
              </Card>
            );
          }
          return (
            <Pressable
              key={cat.id}
              accessibilityRole="button"
              accessibilityLabel={cat.name}
              onPress={() => {
                tap();
                router.push(`/category/${cat.id}`);
              }}
              style={({ pressed }) => ({ width: "47.8%", opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
            >
              <ImageBackground
                source={{ uri: unsplashUrl(photo.photo, 480) }}
                accessibilityLabel={photo.alt}
                style={{ height: 140, borderRadius: 16, overflow: "hidden", justifyContent: "flex-end", backgroundColor: c.surface2 }}
                imageStyle={{ borderRadius: 16 }}
              >
                <View style={{ padding: 10, backgroundColor: "rgba(0,0,0,0.45)" }}>
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{cat.name}</Text>
                  {cat.description ? (
                    <Text numberOfLines={2} style={{ color: "rgba(255,255,255,0.85)", fontSize: 11 }}>
                      {cat.description}
                    </Text>
                  ) : null}
                </View>
              </ImageBackground>
            </Pressable>
          );
        })}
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
