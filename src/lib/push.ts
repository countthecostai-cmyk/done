import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { callAction } from "./api";
import { EAS_PROJECT_ID } from "./env";

const TOKEN_KEY = "done.pushToken";

// Show alerts as banners even while the app is open.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Asks for permission (once) and saves this phone's push token to the
 * signed-in user, so "A Doer accepted your task", "Your Doer is on the way"
 * and the rest arrive as phone alerts. Needs a real device and an EAS
 * project id (see app.config.ts); quietly does nothing otherwise.
 */
export async function registerForPush(): Promise<void> {
  if (Platform.OS === "web" || !Device.isDevice || !EAS_PROJECT_ID) return;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted && existing.canAskAgain) {
      const asked = await Notifications.requestPermissionsAsync();
      granted = asked.granted;
    }
    if (!granted) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: EAS_PROJECT_ID });
    const res = await callAction("push-token", { token, platform: Platform.OS });
    if (res.ok) await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch (e) {
    console.warn("Push registration failed", e);
  }
}

/** Stops alerts to this phone (on sign out). */
export async function unregisterPush(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await callAction("push-token-remove", { token });
  await AsyncStorage.removeItem(TOKEN_KEY);
}
