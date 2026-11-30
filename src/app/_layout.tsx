import * as Notifications from "expo-notifications";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, View, useColorScheme } from "react-native";
import { BrandLoader } from "@/components/Mark";
import { Body, Button, H2 } from "@/components/ui";
import { AgreementGate } from "@/features/shared/AgreementGate";
import { AuthProvider, useAuth } from "@/lib/auth";
import { VARIANT } from "@/lib/env";
import { missingAgreements, type AgreementDoc } from "@/lib/legal";
import { registerForPush } from "@/lib/push";
import { BRAND, usePalette } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}

function Gate() {
  const { ready, bootError, session, userId, retryBoot } = useAuth();
  const scheme = useColorScheme();
  const c = usePalette();

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Web (add-to-home-screen app): take over from the page's static splash
  // and keep the animated loader up briefly, like a native launch.
  const [launchDone, setLaunchDone] = useState(Platform.OS !== "web");
  useEffect(() => {
    if (Platform.OS !== "web") return;
    if (typeof document !== "undefined") document.getElementById("boot-splash")?.remove();
    const t = setTimeout(() => setLaunchDone(true), 1600);
    return () => clearTimeout(t);
  }, []);

  // Phone alerts: register once signed in; tapping one opens the right place.
  useEffect(() => {
    if (!session) return;
    void registerForPush();
    if (Platform.OS === "web") return;
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const data = resp.notification.request.content.data as { task_id?: string } | undefined;
      if (data?.task_id) router.push(`/task/${data.task_id}`);
      else router.push("/alerts");
    });
    return () => sub.remove();
  }, [session]);

  // Agreements: a signed-in person must have agreed to the current Terms
  // (and, for Doers, the Doer Agreement) before using the app.
  const [missing, setMissing] = useState<{ user: string; docs: AgreementDoc[] } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void missingAgreements(userId).then((docs) => {
      if (live) setMissing({ user: userId, docs });
    });
    return () => {
      live = false;
    };
  }, [userId]);
  const agreementsChecked = !userId || missing?.user === userId;

  if (!ready || !launchDone || (session && !bootError && !agreementsChecked)) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: VARIANT === "doer" ? BRAND.cobalt : BRAND.ink }}>
        <BrandLoader variant={VARIANT} size={112} />
      </View>
    );
  }

  if (bootError) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16, backgroundColor: c.bg }}>
        <H2>Can&apos;t connect</H2>
        <Body muted style={{ textAlign: "center" }}>{bootError}</Body>
        <Button title="Try again" onPress={retryBoot} />
      </View>
    );
  }

  if (session && userId && missing && missing.user === userId && missing.docs.length > 0) {
    return (
      <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
        <StatusBar style="auto" />
        <AgreementGate missing={missing.docs} onDone={() => setMissing({ user: userId, docs: [] })} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal", contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="task/[id]" options={{ title: "" }} />
          <Stack.Screen name="category/[id]" options={{ title: "" }} />
          <Stack.Screen name="request/[typeId]" options={{ title: "Request", presentation: "modal" }} />
          <Stack.Screen name="apply" options={{ title: "Become a Doer", presentation: "modal" }} />
          <Stack.Screen name="edit-profile" options={{ title: "Your details", presentation: "modal" }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
