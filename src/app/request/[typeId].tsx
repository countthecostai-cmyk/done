import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Body, Button, Card, Checkbox, ErrorText, Field, H2, Loading, Row, Screen, Small } from "@/components/ui";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatCents } from "@/lib/format";
import { PROHIBITED_SUMMARY } from "@/lib/legal";
import { clearDraft, loadDraft, loadLastAddress, saveDraft, saveLastAddress } from "@/lib/request-draft";
import { MAX_REQUEST_PHOTOS, uploadRequestPhotos, type PickedPhoto } from "@/lib/request-photos";
import {
  dollarsToCents,
  estimateServiceFeeCents,
  MAX_OFFER_CENTS,
  minOfferCents,
  suggestedOfferCents,
} from "@/lib/shared/pricing";
import type { TaskType, TaskTypeAddon } from "@/lib/shared/database.types";
import { supabase } from "@/lib/supabase";
import { usePalette } from "@/lib/theme";

function dollars(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/**
 * One screen to post a task: switch the task type, add photos and details,
 * address, and an offer that starts at a fair price. Everything is saved on
 * the phone as it's typed, so a dropped connection or a closed app loses
 * nothing.
 */
export default function RequestScreen() {
  const c = usePalette();
  const { userId } = useAuth();
  const { typeId: initialTypeId } = useLocalSearchParams<{ typeId: string }>();
  const [typeId, setTypeId] = useState(initialTypeId);
  const [siblings, setSiblings] = useState<TaskType[] | null>(null);
  const [addonsByType, setAddonsByType] = useState<Record<string, TaskTypeAddon[]>>({});
  const [market, setMarket] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<string[]>([]);
  const [address, setAddress] = useState("");
  const [zip, setZip] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [description, setDescription] = useState("");
  const [offer, setOffer] = useState("");
  const [offerEdited, setOfferEdited] = useState(false);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [stage, setStage] = useState<"idle" | "uploading" | "posting">("idle");
  const [scopeAck, setScopeAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const uploaded = useRef(new Map<string, string>());

  // Load this task type, its siblings in the same category, their extras,
  // and typical prices.
  useEffect(() => {
    (async () => {
      const sb = supabase();
      const { data: t } = await sb.from("task_types").select("*").eq("id", initialTypeId).maybeSingle();
      const first = t as TaskType | null;
      if (!first) {
        setSiblings([]);
        return;
      }
      const [{ data: sibs }, { data: addons }, { data: sugg }] = await Promise.all([
        sb.from("task_types").select("*").eq("category_id", first.category_id).eq("active", true).order("sort_order"),
        sb.from("task_type_addons").select("*").eq("active", true).order("sort_order"),
        sb.rpc("suggested_offers"),
      ]);
      const list = ((sibs as TaskType[] | null) ?? []).length ? (sibs as TaskType[]) : [first];
      const byType: Record<string, TaskTypeAddon[]> = {};
      for (const a of (addons as TaskTypeAddon[] | null) ?? []) (byType[a.task_type_id] ??= []).push(a);
      const m: Record<string, number> = {};
      for (const r of (sugg as { task_type_id: string; suggested_cents: number }[] | null) ?? []) m[r.task_type_id] = r.suggested_cents;
      setAddonsByType(byType);
      setMarket(m);
      setSiblings(list);
    })();
  }, [initialTypeId]);

  // Restore a saved draft (same category), or the last address used.
  useEffect(() => {
    if (!siblings) return;
    (async () => {
      const [d, last] = await Promise.all([loadDraft(), loadLastAddress()]);
      if (d && siblings.some((s) => s.id === d.typeId)) {
        setTypeId(d.typeId);
        setQuantity(d.quantity || "1");
        setPicked(d.addonIds ?? []);
        setDescription(d.description ?? "");
        setOffer(d.offer ?? "");
        setOfferEdited(Boolean(d.offerEdited));
        setPhotos(d.photos ?? []);
      }
      setAddress(d?.address || last?.address || "");
      setZip(d?.zip || last?.zip || "");
      setRestored(true);
    })();
  }, [siblings]);

  // Save as they type.
  useEffect(() => {
    if (!restored) return;
    const t = setTimeout(() => {
      void saveDraft({ typeId, quantity, addonIds: picked, address, zip, description, offer, offerEdited, photos });
    }, 400);
    return () => clearTimeout(t);
  }, [restored, typeId, quantity, picked, address, zip, description, offer, offerEdited, photos]);

  const type = siblings?.find((s) => s.id === typeId) ?? null;
  const addons = useMemo(() => addonsByType[typeId] ?? [], [addonsByType, typeId]);
  const usesQuantity = type && ["hourly", "quantity", "distance"].includes(type.pricing_model);
  const addonTotal = addons.filter((a) => picked.includes(a.id)).reduce((s, a) => s + (a.price_cents ?? 0), 0);
  const suggested = suggestedOfferCents(type, usesQuantity ? Number(quantity) || 1 : null, addonTotal, market[typeId]);
  const minimum = minOfferCents(type);
  const shownOffer = offerEdited ? offer : dollars(suggested);
  const offerCents = dollarsToCents(shownOffer);
  const offerValid = Number.isFinite(offerCents) && offerCents >= minimum && offerCents <= MAX_OFFER_CENTS;
  const serviceFee = offerValid ? estimateServiceFeeCents(offerCents, false) : 0;
  const busy = stage !== "idle";

  function switchType(id: string) {
    if (id === typeId) return;
    setTypeId(id);
    setPicked([]);
  }

  async function addPhoto(camera: boolean) {
    setError(null);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(camera ? "Camera access is off. Turn it on in Settings to take a photo." : "Photo access is off. Turn it on in Settings to choose a photo.");
      return;
    }
    const room = MAX_REQUEST_PHOTOS - photos.length;
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 0.6,
      exif: false,
      allowsMultipleSelection: !camera,
      selectionLimit: room,
    };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled) return;
    const next = res.assets.map((a, i) => ({
      uri: a.uri,
      type: a.mimeType ?? "image/jpeg",
      name: a.fileName ?? `photo-${Date.now()}-${i}.jpg`,
    }));
    setPhotos((p) => [...p, ...next].slice(0, MAX_REQUEST_PHOTOS));
  }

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
    if (!scopeAck) return setError("Tick the box to confirm this is exactly what you need done.");
    if (!userId) return setError("Please sign in again.");

    let paths: string[] = [];
    try {
      if (photos.length) {
        setStage("uploading");
        const todo = photos.filter((p) => !uploaded.current.has(p.uri));
        const fresh = await uploadRequestPhotos(userId, todo);
        todo.forEach((p, i) => uploaded.current.set(p.uri, fresh[i]));
        paths = photos.map((p) => uploaded.current.get(p.uri)!).filter(Boolean);
      }
    } catch (e) {
      setStage("idle");
      return setError(e instanceof Error ? e.message : "A photo didn't upload. Please try again.");
    }

    setStage("posting");
    const res = await callAction<{ taskId: string }>("create-task", {
      fields: {
        task_type_id: typeId,
        address: address.trim(),
        zip_code: zip.trim(),
        quantity: usesQuantity ? quantity : undefined,
        description: description.trim() || undefined,
        selected_addon_ids: picked,
        offer: (offerCents / 100).toFixed(2),
        scope_ack: "on",
        photo_paths: paths,
      },
    });
    setStage("idle");
    if (!res.ok || !res.taskId) {
      const raw = res.error ?? "";
      const network = /load failed|network|fetch|failed to fetch|timed out/i.test(raw);
      return setError(
        network || !raw
          ? "We couldn't reach Done. Check your connection and tap Post again. Your request is saved."
          : raw
      );
    }
    await Promise.all([clearDraft(), saveLastAddress(address.trim(), zip.trim())]);
    router.dismissAll();
    router.push(`/task/${res.taskId}`);
  }

  if (!siblings) return <Loading />;
  if (!type) {
    return (
      <Screen>
        <Body muted>This task is not available right now.</Body>
      </Screen>
    );
  }

  const chip = (on: boolean) => ({
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: on ? c.accent : c.line,
    backgroundColor: on ? c.accent : c.surface,
  });

  return (
    <Screen>
      <Stack.Screen options={{ title: "Get it done" }} />

      {siblings.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {siblings.map((s) => (
            <Pressable key={s.id} onPress={() => switchType(s.id)} style={chip(s.id === typeId)} accessibilityRole="button" accessibilityState={{ selected: s.id === typeId }}>
              <Text style={{ color: s.id === typeId ? "#fff" : c.text, fontWeight: "600", fontSize: 14 }}>{s.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {type.description ? <Small>{type.description}</Small> : null}

      {usesQuantity && (
        <Field
          label={`How many ${type.unit_label ? `${type.unit_label}s` : "units"}?`}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
        />
      )}

      {addons.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {addons.map((a) => {
            const on = picked.includes(a.id);
            return (
              <Pressable key={a.id} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== a.id) : [...p, a.id]))} style={chip(on)}>
                <Text style={{ color: on ? "#fff" : c.text, fontSize: 13 }}>{on ? "✓ " : "+ "}{a.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <Card>
        <H2>Show or tell your Doer</H2>
        <Small>
          A photo saves typing. Add up to {MAX_REQUEST_PHOTOS}. Be specific: your Doer agrees to this task and nothing
          more, and anything extra has to be agreed in the app.
        </Small>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {photos.map((p, i) => (
            <View key={p.uri} style={{ width: 72, height: 72, borderRadius: 10, overflow: "hidden" }}>
              <Image source={{ uri: p.uri }} style={{ width: 72, height: 72 }} contentFit="cover" />
              <Pressable
                onPress={() => setPhotos((ps) => ps.filter((_, idx) => idx !== i))}
                accessibilityLabel={`Remove photo ${i + 1}`}
                style={{ position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" }}
              >
                <Text style={{ color: "#fff", fontSize: 12 }}>✕</Text>
              </Pressable>
            </View>
          ))}
          {photos.length < MAX_REQUEST_PHOTOS && (
            <>
              {Platform.OS !== "web" && (
                <Pressable onPress={() => addPhoto(true)} style={{ width: 72, height: 72, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ fontSize: 20, color: c.muted }}>📷</Text>
                  <Text style={{ fontSize: 11, color: c.muted }}>Camera</Text>
                </Pressable>
              )}
              <Pressable onPress={() => addPhoto(false)} style={{ width: 72, height: 72, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 20, color: c.muted }}>＋</Text>
                <Text style={{ fontSize: 11, color: c.muted }}>Add photo</Text>
              </Pressable>
            </>
          )}
        </View>
        <Field
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={2000}
          placeholder="Anything else? Gate code, what to bring (optional)"
        />
      </Card>

      <Field label="Address" value={address} onChangeText={setAddress} placeholder="123 Main St, Apt 4" autoComplete="street-address" textContentType="fullStreetAddress" />
      <Field label="ZIP code" value={zip} onChangeText={(v) => setZip(v.replace(/\D/g, ""))} placeholder="75201" keyboardType="number-pad" maxLength={5} autoComplete="postal-code" textContentType="postalCode" />

      <Field
        label="Your offer ($)"
        value={shownOffer}
        onChangeText={(v) => {
          setOffer(v);
          setOfferEdited(true);
        }}
        keyboardType="decimal-pad"
      />
      <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Small>
            {market[typeId] ? `Most people offer about ${formatCents(suggested)}.` : `A fair price is about ${formatCents(suggested)}.`} Minimum {formatCents(minimum)}.
          </Small>
        </View>
        {offerEdited && offerCents !== suggested ? (
          <Pressable
            onPress={() => {
              setOfferEdited(false);
              setOffer("");
            }}
            style={chip(false)}
          >
            <Text style={{ color: c.text, fontSize: 13 }}>Use {formatCents(suggested)}</Text>
          </Pressable>
        ) : null}
      </Row>

      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <Body muted>{offerValid ? `Includes ${formatCents(serviceFee)} service fee` : "Service fee 8%"}</Body>
          <Body style={{ fontWeight: "700" }}>{offerValid ? formatCents(offerCents + serviceFee) : "—"}</Body>
        </Row>
        <Small>You only pay after the work is done and you confirm it. Doers can accept your offer or counter.</Small>
      </Card>

      <Card>
        <Checkbox checked={scopeAck} onChange={setScopeAck}>
          This task is exactly what I need done, and it isn&apos;t on Done&apos;s prohibited list. I understand only this task is
          covered, and any change must be agreed in the app.
        </Checkbox>
        <Small>{PROHIBITED_SUMMARY}</Small>
      </Card>

      <ErrorText>{error}</ErrorText>
      <Button
        title={stage === "uploading" ? "Adding your photos…" : stage === "posting" ? "Posting…" : "Get it done"}
        onPress={submit}
        loading={busy}
        disabled={!offerValid || busy}
      />
      <Small>Saved on your phone until it posts. Approved Doers near you see the address and photos.</Small>
    </Screen>
  );
}
