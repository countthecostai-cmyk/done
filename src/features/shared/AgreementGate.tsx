import { useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Body, Button, Checkbox, ErrorText, H1, Small } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { acceptAgreements, DOER_AGREEMENT_URL, TERMS_URL, type AgreementDoc } from "@/lib/legal";
import { usePalette } from "@/lib/theme";

/**
 * Shown once to a signed-in person who hasn't agreed to the current Terms
 * (and, in the Doer app, the Doer Agreement), for example an account made
 * before the agreements existed or after a new version. The database refuses
 * posting or accepting a task without it, so we ask up front.
 */
export function AgreementGate({ missing, onDone }: { missing: AgreementDoc[]; onDone: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { userId, signOut } = useAuth();
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsDoer = missing.includes("doer_agreement");

  async function submit() {
    if (!agree) return setError("Tick the box to agree before continuing.");
    if (!userId) return;
    setBusy(true);
    setError(null);
    const err = await acceptAgreements(userId, missing);
    setBusy(false);
    if (err) setError(err);
    else onDone();
  }

  const link = (title: string, url: string) => (
    <Text style={{ color: c.accent, fontWeight: "600" }} onPress={() => void Linking.openURL(url)} accessibilityRole="link">
      {title}
    </Text>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 24, paddingTop: insets.top + 32, gap: 16 }}>
      <H1>Before you continue</H1>
      <Body>
        Done connects you with independent Doers. Done only covers the task that&apos;s agreed in the app, and any change has to be
        agreed in the app too.
      </Body>
      <View style={{ gap: 6 }}>
        <Body>Read: {link("Terms of Service", TERMS_URL)}</Body>
        {needsDoer ? <Body>Read: {link("Doer Independent Contractor Agreement", DOER_AGREEMENT_URL)}</Body> : null}
      </View>
      <Checkbox checked={agree} onChange={setAgree}>
        {needsDoer && missing.includes("customer_terms")
          ? "I agree to the Terms of Service and the Doer Independent Contractor Agreement."
          : needsDoer
            ? "I agree to the Doer Independent Contractor Agreement."
            : "I agree to the Terms of Service."}
      </Checkbox>
      <ErrorText>{error}</ErrorText>
      <Button title="Agree and continue" onPress={submit} loading={busy} />
      <Button title="Sign out" kind="ghost" onPress={() => void signOut()} />
      <Small>We save the date and version you agreed to.</Small>
    </ScrollView>
  );
}
