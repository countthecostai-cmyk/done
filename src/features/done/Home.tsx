import { router, Stack } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import { Body, Card, H2, Row, Screen, Small, tap } from "@/components/ui";
import { SkeletonBlock } from "@/components/Skeleton";
import { CATEGORY_PHOTOS, unsplashUrl } from "@/lib/photos";
import { priceHint } from "@/lib/price-hint";
import { TaskRow, type TaskListItem } from "@/components/TaskRow";
import { useAuth } from "@/lib/auth";
import { useRealtime } from "@/lib/realtime";
import { ACTIVE_TASK_STATUSES } from "@/lib/shared/task-state-machine";
import type { Category, TaskType } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";
import { usePalette } from "@/lib/theme";

/** Task types whose name or description contains every word typed. */
function matchTypes(types: TaskType[], query: string): TaskType[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return types
    .filter((t) => {
      const hay = `${t.name} ${t.description ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .slice(0, 6);
}

export function DoneHome() {
  const c = usePalette();
  const { userId } = useAuth();
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [types, setTypes] = useState<TaskType[]>([]);
  const [active, setActive] = useState<TaskListItem[]>([]);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    const sb = supabase();
    const [{ data: cats }, { data: tt }, { data: tasks }] = await Promise.all([
      sb.from("categories").select("*").eq("active", true).order("sort_order"),
      sb.from("task_types").select("*").eq("active", true).order("sort_order"),
      sb
        .from("tasks")
        .select("id, title, status, address, price_cents, currency, created_at, updated_at, task_types(name)")
        .eq("requester_id", userId)
        .in("status", ACTIVE_TASK_STATUSES)
        .order("updated_at", { ascending: false })
        .limit(5),
    ]);
    setCategories((cats as Category[]) ?? []);
    setTypes((tt as TaskType[]) ?? []);
    setActive((tasks as unknown as TaskListItem[]) ?? []);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);
  useRealtime("home", [{ table: "tasks", filter: `requester_id=eq.${userId}` }], load, !!userId);

  const matches = useMemo(() => matchTypes(types, query), [types, query]);
  const searching = query.trim().length > 0;

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Stack.Screen options={{ title: "Home", headerShown: true }} />

      <View style={{ gap: 14, paddingTop: 4 }}>
        <Text style={{ fontSize: 28, fontWeight: "700", color: c.text, letterSpacing: -0.5 }}>
          What do you need done?
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            backgroundColor: c.surface,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: focused ? c.accent : c.line,
            paddingHorizontal: 16,
          }}
        >
          {/* Magnifier, drawn so it needs no icon font. */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 18, height: 18 }}>
            <View style={{ width: 13, height: 13, borderRadius: 7, borderWidth: 2, borderColor: c.muted }} />
            <View
              style={{
                position: "absolute",
                width: 2,
                height: 7,
                borderRadius: 1,
                backgroundColor: c.muted,
                right: 2,
                bottom: -1,
                transform: [{ rotate: "-45deg" }],
              }}
            />
          </View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Moving, cleaning, yard work…"
            placeholderTextColor={c.muted}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="What do you need done?"
            onSubmitEditing={() => {
              if (matches[0]) router.push(`/request/${matches[0].id}`);
            }}
            style={{ flex: 1, paddingVertical: 16, fontSize: 17, color: c.text }}
          />
          {searching ? (
            <Text onPress={() => setQuery("")} style={{ color: c.muted, fontSize: 15 }} accessibilityRole="button">
              Clear
            </Text>
          ) : null}
        </View>
      </View>

      {searching ? (
        <View style={{ gap: 10 }}>
          {matches.length === 0 ? (
            <Body muted>No exact match. Pick a category below and choose the closest task.</Body>
          ) : (
            matches.map((t) => (
              <Card key={t.id} onPress={() => router.push(`/request/${t.id}`)}>
                <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                  <Body style={{ fontWeight: "600", flex: 1 }}>{t.name}</Body>
                  <Body muted>{priceHint(t)}</Body>
                </Row>
              </Card>
            ))
          )}
        </View>
      ) : null}

      {active.length > 0 && !searching && (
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

      <View style={{ gap: 12, marginTop: 12 }}>
        <H2>Browse</H2>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {categories === null
            ? [0, 1, 2, 3].map((i) => (
                <View key={i} style={{ width: "47.8%", gap: 8 }}>
                  <SkeletonBlock height={110} radius={14} />
                  <SkeletonBlock width="60%" height={14} />
                </View>
              ))
            : categories.map((cat) => {
                const photo = CATEGORY_PHOTOS[cat.slug];
                return (
                  <Pressable
                    key={cat.id}
                    accessibilityRole="button"
                    accessibilityLabel={cat.name}
                    onPress={() => {
                      tap();
                      router.push(`/category/${cat.id}`);
                    }}
                    style={({ pressed }) => ({ width: "47.8%", gap: 8, opacity: pressed ? 0.75 : 1 })}
                  >
                    {photo ? (
                      <Image
                        source={{ uri: unsplashUrl(photo.photo, 480) }}
                        accessibilityLabel={photo.alt}
                        style={{ height: 110, borderRadius: 14, backgroundColor: c.surface2 }}
                      />
                    ) : (
                      <View
                        style={{
                          height: 110,
                          borderRadius: 14,
                          backgroundColor: c.surface2,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text style={{ fontSize: 30 }}>{cat.icon ?? "✅"}</Text>
                      </View>
                    )}
                    <View>
                      <Body style={{ fontWeight: "600" }}>{cat.name}</Body>
                      {cat.description ? (
                        <Small>{cat.description}</Small>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
        </View>
        <Small>Your Doer is only paid once the job is done.</Small>
      </View>
    </Screen>
  );
}
