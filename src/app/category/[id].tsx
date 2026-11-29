import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Body, Card, Empty, Loading, Row, Screen, Small } from "@/components/ui";
import { priceHint } from "@/lib/price-hint";
import type { Category, TaskType } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [category, setCategory] = useState<Category | null>(null);
  const [types, setTypes] = useState<TaskType[] | null>(null);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const [{ data: cat }, { data: tt }] = await Promise.all([
        sb.from("categories").select("*").eq("id", id).maybeSingle(),
        sb.from("task_types").select("*").eq("category_id", id).eq("active", true).order("sort_order"),
      ]);
      setCategory(cat as Category);
      setTypes((tt as TaskType[]) ?? []);
    })();
  }, [id]);

  if (!types) return <Loading />;
  return (
    <Screen>
      <Stack.Screen options={{ title: category?.name ?? "" }} />
      {types.length === 0 && <Empty title="Nothing here yet" body="Check back soon." />}
      {types.map((t) => (
        <Card key={t.id} onPress={() => router.push(`/request/${t.id}`)}>
          <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <Body style={{ fontWeight: "700", flex: 1 }}>{t.name}</Body>
            <Body style={{ fontWeight: "600" }}>{priceHint(t)}</Body>
          </Row>
          {t.description ? <Small>{t.description}</Small> : null}
        </Card>
      ))}
    </Screen>
  );
}
