import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { Body, Button, Card, Checkbox, Divider, ErrorText, Field, H2, KV, Loading, Row, Screen, Small } from "@/components/ui";
import { callAction } from "@/lib/api";
import { formatCents } from "@/lib/format";
import { PROHIBITED_SUMMARY } from "@/lib/legal";
import { estimatePriceCents } from "@/lib/shared/pricing";
import type { TaskType, TaskTypeAddon } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";

export default function RequestScreen() {
  const { typeId } = useLocalSearchParams<{ typeId: string }>();
  const [type, setType] = useState<TaskType | null>(null);
  const [addons, setAddons] = useState<TaskTypeAddon[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [address, setAddress] = useState("");
  const [zip, setZip] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [description, setDescription] = useState("");
  const [scopeAck, setScopeAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const [{ data: t }, { data: a }] = await Promise.all([
        sb.from("task_types").select("*").eq("id", typeId).maybeSingle(),
        sb.from("task_type_addons").select("*").eq("task_type_id", typeId).eq("active", true).order("sort_order"),
      ]);
      setType(t as TaskType);
      setAddons((a as TaskTypeAddon[]) ?? []);
    })();
  }, [typeId]);

  const usesQuantity = type && ["hourly", "quantity", "distance"].includes(type.pricing_model);
  const qty = usesQuantity ? Number(quantity) || 0 : null;
  const addonTotal = addons.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.price_cents, 0);
  const estimate = useMemo(() => (type ? estimatePriceCents(type, qty, addonTotal) : 0), [type, qty, addonTotal]);

  async function submit() {
    setError(null);
    if (address.trim().length < 3) return setError("Enter the address where the task happens.");
    if (!/^\d{5}$/.test(zip.trim())) return setError("Enter a 5-digit ZIP code.");
    if (usesQuantity && !(Number(quantity) > 0)) return setError(`Enter how many ${type?.unit_label ?? "units"}.`);
    if (!scopeAck) return setError("Tick the box to confirm this is exactly what you need done.");
    setBusy(true);
    const res = await callAction<{ taskId: string }>("create-task", {
      fields: {
        task_type_id: typeId,
        address: address.trim(),
        zip_code: zip.trim(),
        quantity: usesQuantity ? quantity : undefined,
        description: description.trim() || undefined,
        selected_addon_ids: picked,
        scope_ack: "on",
      },
    });
    setBusy(false);
    if (!res.ok || !res.taskId) return setError(res.error ?? "Couldn't post your task. Please try again.");
    router.dismissAll();
    router.push(`/task/${res.taskId}`);
  }

  if (!type) return <Loading />;

  return (
    <Screen>
      <Stack.Screen options={{ title: type.name }} />
      {type.description ? <Body muted>{type.description}</Body> : null}

      <Field label="Address" value={address} onChangeText={setAddress} placeholder="123 Main St, Apt 4" autoComplete="street-address" textContentType="fullStreetAddress" />
      <Field label="ZIP code" value={zip} onChangeText={setZip} placeholder="75201" keyboardType="number-pad" maxLength={5} autoComplete="postal-code" textContentType="postalCode" />
      {usesQuantity && (
        <Field
          label={`How many ${type.unit_label ? `${type.unit_label}s` : "units"}?`}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
        />
      )}
      <Field
        label="What exactly should the Doer do? (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
        placeholder="Exactly what you need done, plus gate code or what to bring. The Doer only does what's written here."
      />

      {addons.length > 0 && (
        <Card>
          <H2>Add-ons</H2>
          {addons.map((a) => {
            const on = picked.includes(a.id);
            return (
              <Pressable key={a.id} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== a.id) : [...p, a.id]))}>
                <Row style={{ justifyContent: "space-between", paddingVertical: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Body>{a.name}</Body>
                    <Small>+{formatCents(a.price_cents)}</Small>
                  </View>
                  <Switch value={on} onValueChange={(v) => setPicked((p) => (v ? [...p, a.id] : p.filter((x) => x !== a.id)))} />
                </Row>
              </Pressable>
            );
          })}
        </Card>
      )}

      <Card>
        <KV k="Estimated price" v={formatCents(estimate)} />
        <Divider />
        <Small>
          You only pay after the work is done and you confirm it. The final price is set when you post.
        </Small>
      </Card>

      <Card>
        <Checkbox checked={scopeAck} onChange={setScopeAck}>
          This task is exactly what I need done, and it isn&apos;t on Done&apos;s prohibited list. I understand only this task is
          covered, and any change must be agreed in the app.
        </Checkbox>
        <Small>{PROHIBITED_SUMMARY}</Small>
      </Card>

      <ErrorText>{error}</ErrorText>
      <Button title="Post task" onPress={submit} loading={busy} />
      <Small>Approved Doers near you can see the address so they can decide whether to take the task.</Small>
    </Screen>
  );
}
