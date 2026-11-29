import { router, Stack } from "expo-router";
import { useState } from "react";
import { Body, Button, ErrorText, Field, H1, Screen, Small } from "@/components/ui";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function Apply() {
  const { refreshProfile } = useAuth();
  const [bio, setBio] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const r = await callAction("apply", { fields: { bio } });
    setBusy(false);
    if (r.error) return setError(r.error);
    await refreshProfile();
    router.back();
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Apply", headerShown: true, presentation: "modal" }} />
      <H1>Become a Doer</H1>
      <Body muted>Tell Requesters about the work you do and your experience. The Done team reviews every application.</Body>
      <Field label="About you" value={bio} onChangeText={setBio} multiline maxLength={2000} placeholder="Skills, experience, the kinds of jobs you take" />
      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Send application" onPress={submit} loading={busy} />
      <Small>You&apos;ll get an alert when you&apos;re approved.</Small>
    </Screen>
  );
}
