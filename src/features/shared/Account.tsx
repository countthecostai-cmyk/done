import * as WebBrowser from "expo-web-browser";
import Constants from "expo-constants";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { confirmAsk, showAlert, Body, Button, Card, H2, KV, Screen, Small } from "@/components/ui";
import { Mark } from "@/components/Mark";
import { callAction } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { APP_NAME, IS_DOER, VARIANT } from "@/lib/env";
import { unregisterPush } from "@/lib/push";
import { siteUrl } from "@/lib/supabase";

export function Account() {
  const { email, profile, doerProfile, signOut } = useAuth();
  const [busy, setBusy] = useState<"out" | "delete" | null>(null);

  async function doSignOut() {
    setBusy("out");
    await unregisterPush();
    await signOut();
    setBusy(null);
  }

  async function doDelete() {
    const ok = await confirmAsk(
      "Delete your account?",
      "This signs you out and removes your name, phone and alerts. Past tasks stay on record for receipts and disputes. This can't be undone.",
      "Delete account"
    );
    if (!ok) return;
    setBusy("delete");
    const r = await callAction("delete-account");
    if (r.error) {
      setBusy(null);
      return showAlert("Couldn't delete your account", r.error);
    }
    await unregisterPush();
    await signOut();
    setBusy(null);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: "Account", headerLargeTitle: true, headerShown: true }} />
      <Card style={{ alignItems: "center" }}>
        <Mark variant={VARIANT} size={64} />
        <H2>{profile?.full_name || "Your account"}</H2>
        <Small>{email}</Small>
      </Card>

      <Card>
        <KV k="Name" v={profile?.full_name || "Not set"} />
        <KV k="Phone" v={profile?.phone || "Not set"} />
        {IS_DOER && doerProfile ? <KV k="Doer status" v={doerProfile.status[0].toUpperCase() + doerProfile.status.slice(1)} /> : null}
        <Button title="Edit details" kind="secondary" onPress={() => router.push("/edit-profile")} />
      </Card>

      <Card>
        <H2>Help</H2>
        <Body muted>Questions about a task or a payment? Our support team can help.</Body>
        <Button title="Contact support" kind="secondary" onPress={() => void WebBrowser.openBrowserAsync(`${siteUrl}/support`)} />
      </Card>

      <Button title="Sign out" kind="secondary" onPress={doSignOut} loading={busy === "out"} />
      <Button title="Delete account" kind="ghost" onPress={doDelete} loading={busy === "delete"} />
      <Small>
        {APP_NAME} {Constants.expoConfig?.version ?? ""}
      </Small>
    </Screen>
  );
}
