import { useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Mark } from "@/components/Mark";
import { Body, Button, Checkbox, ErrorText, Field, Notice } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { APP_NAME, IS_DOER, TAGLINE, VARIANT } from "@/lib/env";
import { DOER_AGREEMENT_URL, TERMS_URL } from "@/lib/legal";
import { BRAND, usePalette } from "@/lib/theme";

export default function SignIn() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setInfo(null);
    if (!email.includes("@")) return setError("Enter your email.");
    if (!password) return setError("Enter your password.");
    if (mode === "up" && !agree)
      return setError(IS_DOER ? "Tick the box to agree to the Terms and the Doer Agreement." : "Tick the box to agree to the Terms of Service.");
    setBusy(true);
    if (mode === "in") {
      const err = await signIn(email, password);
      if (err) setError(err);
    } else {
      const { error: err, needsConfirm } = await signUp(name, email, password);
      if (err) setError(err);
      else if (needsConfirm) {
        setInfo("Check your email and tap the link to confirm your account, then sign in here.");
        setMode("in");
      }
    }
    setBusy(false);
  }

  async function forgot() {
    setError(null);
    if (!email.includes("@")) return setError("Enter your email first, then tap Forgot password.");
    const err = await resetPassword(email);
    if (err) setError(err);
    else setInfo("We emailed you a link to reset your password.");
  }

  const heroBg = IS_DOER ? BRAND.cobalt : BRAND.ink;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ backgroundColor: heroBg, paddingTop: insets.top + 48, paddingBottom: 36, paddingHorizontal: 24, gap: 14 }}>
          <Mark variant={VARIANT} size={64} tile={false} />
          <Text style={{ color: "#fff", fontSize: 40, fontWeight: "800", letterSpacing: -1 }}>
            {APP_NAME.toLowerCase()}
            {!IS_DOER && <Text style={{ color: BRAND.cobaltLight }}>.</Text>}
          </Text>
          <Text style={{ color: "rgba(255,255,255,0.82)", fontSize: 17, lineHeight: 23 }}>{TAGLINE}</Text>
        </View>

        <View style={{ padding: 24, gap: 14, flex: 1 }}>
          <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 12, padding: 4 }}>
            {(["in", "up"] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  setMode(m);
                  setError(null);
                }}
                style={{ flex: 1, paddingVertical: 10, borderRadius: 9, backgroundColor: mode === m ? c.surface : "transparent", alignItems: "center" }}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
              >
                <Text style={{ fontWeight: "600", color: mode === m ? c.text : c.muted }}>{m === "in" ? "Sign in" : "Create account"}</Text>
              </Pressable>
            ))}
          </View>

          {info ? <Notice tone="success">{info}</Notice> : null}

          {mode === "up" && (
            <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" placeholder="Jordan Smith" />
          )}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder="you@example.com"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            textContentType={mode === "in" ? "password" : "newPassword"}
            placeholder={mode === "up" ? "At least 8 characters" : ""}
            onSubmitEditing={submit}
            returnKeyType="go"
          />
          {mode === "up" && (
            <Checkbox checked={agree} onChange={setAgree}>
              <Text style={{ color: c.text, fontSize: 14, lineHeight: 20 }}>
                I agree to Done&apos;s{" "}
                <Text style={{ color: c.accent, fontWeight: "600" }} onPress={() => void Linking.openURL(TERMS_URL)} accessibilityRole="link">
                  Terms of Service
                </Text>
                {IS_DOER ? (
                  <>
                    {" "}and the{" "}
                    <Text style={{ color: c.accent, fontWeight: "600" }} onPress={() => void Linking.openURL(DOER_AGREEMENT_URL)} accessibilityRole="link">
                      Doer Independent Contractor Agreement
                    </Text>
                  </>
                ) : null}
                , including that Done only covers the task agreed in the app.
              </Text>
            </Checkbox>
          )}
          <ErrorText>{error}</ErrorText>
          <Button title={mode === "in" ? "Sign in" : "Create account"} onPress={submit} loading={busy} />
          {mode === "in" && <Button title="Forgot password?" kind="ghost" onPress={forgot} />}
          {IS_DOER && mode === "up" && (
            <Body muted>After you sign up, you&apos;ll apply to be a Doer. Once approved, you can pick up tasks near you.</Body>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
