import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Platform, AppState } from "react-native";
import { API_URL } from "./env";
import { demoClient } from "./demo";

export const DEMO = process.env.EXPO_PUBLIC_DEMO === "1";

/**
 * The app gets the Supabase URL and public (anon) key from its website at
 * launch (/api/mobile/config), then caches them so a later cold start
 * works offline. Every query runs as the signed-in user, so the database's
 * row-level security is the real gate, exactly as on the websites.
 */
const CONFIG_KEY = "done.config.v1";
type RemoteConfig = { supabaseUrl: string; supabaseAnonKey: string; siteUrl?: string | null };

let client: SupabaseClient | null = null;
export let siteUrl: string = API_URL;

async function loadConfig(): Promise<RemoteConfig> {
  const envUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const envKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (envUrl && envKey) return { supabaseUrl: envUrl, supabaseAnonKey: envKey };

  try {
    const res = await fetch(`${API_URL}/api/mobile/config`);
    const json = (await res.json()) as RemoteConfig;
    if (json.supabaseUrl && json.supabaseAnonKey) {
      await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(json));
      return json;
    }
  } catch {
    // fall through to the cached copy
  }
  const cached = await AsyncStorage.getItem(CONFIG_KEY);
  if (cached) return JSON.parse(cached) as RemoteConfig;
  throw new Error("Can't reach Done right now. Check your connection and try again.");
}

export async function initSupabase(): Promise<SupabaseClient> {
  if (client) return client;
  if (DEMO) return (client = demoClient());
  const cfg = await loadConfig();
  if (cfg.siteUrl) siteUrl = cfg.siteUrl.replace(/\/$/, "");
  client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: Platform.OS === "web",
    },
  });
  if (Platform.OS !== "web") {
    // Keep the session fresh only while the app is open (Supabase RN guide).
    AppState.addEventListener("change", (state) => {
      if (!client) return;
      if (state === "active") client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
  }
  return client;
}

export function supabase(): SupabaseClient {
  if (!client) throw new Error("Supabase is not ready yet.");
  return client;
}
