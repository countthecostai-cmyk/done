import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { Body, Button, Card, Divider, ErrorText, Field, H2, KV, Loading, Row, Screen, Small } from "@/components/ui";
import { callAction } from "@/lib/api";
import { formatCents } from "@/lib/format";
import { dollarsToCents, estimateServiceFeeCents, MAX_OFFER_CENTS, minOfferCents } from "@/lib/shared/pricing";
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
  const [offer, setOffer] = useState("");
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
  // No set price: the customer names their own offer, at or above the
  // task type's minimum. Doers accept it or counter.
  const minimum = minOfferCents(type);
  const offerCents = dollarsToCents(offer);
  const offerValid = Number.isFinite(offerCents) && offerCents >= minimum && offerCents <= MAX_OFFER_CENTS;
  const serviceFee = offerValid ? estimateServiceFeeCents(offerCents, false) : 0;

  async function submit() {
    setError(null);
    if (address.trim().length < 3) return setError("Enter the address where the task happens.");
    if (!/^\d{5}$/.test(zip.trim())) return setError("Enter a 5-digit ZIP code.");
    if (usesQuantity && !(Number(quantity) > 0)) return setError(`Enter how many ${type?.unit_label ?? "units"}.`);
    if (!offerValid) {
      return setError(
        Number.isFinite(offerCents) && offerCents > MAX_OFFER_CENTS
          ? `Offers can be at most ${formatCents(MAX_OFFER_CENTS)}.`
          : `Your offer must be at least ${formatCents(minimum)}.`
      );
    }
    setBusy(true);
    const res = await callAction<{ taskId: string }>("create-task", {
      fields: {
        task_type_id: typeId,
        address: address.trim(),
        zip_code: zip.trim(),
        quantity: usesQuantity ? quantity : undefined,
        description: description.trim() || undefined,
        selected_addon_ids: picked,
        offer: (offerCents / 100).toFixed(2),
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
        label="Details for your Doer (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
        placeholder="Gate code, what to bring, anything they should know"
      />

      {addons.length > 0 && (
        <Card>
          <H2>Extras you need</H2>
          {addons.map((a) => {
            const on = picked.includes(a.id);
            return (
              <Pressable key={a.id} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== a.id) : [...p, a.id]))}>
                <Row style={{ justifyContent: "space-between", paddingVertical: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Body>{a.name}</Body>
                  </View>
                  <Switch value={on} onValueChange={(v) => setPicked((p) => (v ? [...p, a.id] : p.filter((x) => x !== a.id)))} />
                </Row>
              </Pressable>
            );
          })}
        </Card>
      )}

      <Field
        label="Your offer ($)"
        value={offer}
        onChangeText={setOffer}
        keyboardType="decimal-pad"
        placeholder={(minimum / 100).toFixed(0)}
      />
      <Small>
        Name your price. Minimum {formatCents(minimum)}. Doers can accept it or send a counter-offer, and you choose.
      </Small>

      <Card>
        <KV k="Your offer" v={offerValid ? formatCents(offerCents) : "—"} />
        <KV k="Service fee" v={offerValid ? formatCents(serviceFee) : "—"} />
        <KV k="Total if accepted" v={offerValid ? formatCents(offerCents + serviceFee) : "—"} />
        <Divider />
        <Small>
          Done Plus members pay no service fee. You only pay after the work is done and you confirm it.
        </Small>
      </Card>

      <ErrorText>{error}</ErrorText>
      <Button title="Post my offer" onPress={submit} loading={busy} disabled={!offerValid} />
      <Small>Approved Doers near you can see the address so they can decide whether to take the task.</Small>
    </Screen>
  );
}
