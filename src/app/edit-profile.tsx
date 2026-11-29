import { router, Stack } from "expo-router";
import { useState } from "react";
import { Button, ErrorText, Field, Screen } from "@/components/ui";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { IS_DOER } from "@/lib/env";
import { supabase } from "@/lib/supabase";

export default function EditProfile() {
  const { userId, profile, doerProfile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [bio, setBio] = useState(doerProfile?.bio ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    let err: string | null = null;
    if (IS_DOER) {
      const r = await callAction("update-profile", { fields: { full_name: name, phone, bio } });
      err = r.error ?? null;
    } else if (userId) {
      const { error: e } = await supabase()
        .from("profiles")
        .update({ full_name: name.trim().slice(0, 200) || null, phone: phone.trim().slice(0, 40) || null })
        .eq("id", userId);
      err = e?.message ?? null;
    }
    setBusy(false);
    if (err) return setError(err);
    await refreshProfile();
    router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Your details", headerShown: true, presentation: "modal" }} />
      <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      {IS_DOER && doerProfile && <Field label="About you" value={bio} onChangeText={setBio} multiline maxLength={2000} />}
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Save" onPress={save} loading={busy} />
    </Screen>
  );
}
