import { Platform } from "react-native";
import { API_URL } from "./env";
import { DEMO, supabase } from "./supabase";

export type ApiResult<T = Record<string, unknown>> = {
  ok: boolean;
  error?: string;
  redirect?: string;
} & Partial<T>;

async function token(): Promise<string> {
  const { data } = await supabase().auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error("You must be signed in.");
  return t;
}

/**
 * Calls one of the website's actions (POST /api/mobile/<action>) as the
 * signed-in user. Never throws: failures come back as { ok: false, error }.
 */
export async function callAction<T = Record<string, unknown>>(
  action: string,
  body: Record<string, unknown> = {}
): Promise<ApiResult<T>> {
  if (DEMO) return { ok: true } as ApiResult<T>;
  try {
    const res = await fetch(`${API_URL}/api/mobile/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => null)) as ApiResult<T> | null;
    if (!json) return { ok: false, error: `Something went wrong (${res.status}). Please try again.` } as ApiResult<T>;
    return json;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error. Please try again." } as ApiResult<T>;
  }
}

/** Same, but multipart (used to send a completion photo). */
export async function callActionWithPhoto(
  action: string,
  taskId: string,
  fields: Record<string, string>,
  photo?: { uri: string; name: string; type: string } | null
): Promise<ApiResult> {
  try {
    const form = new FormData();
    form.append("taskId", taskId);
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    if (photo) {
      if (Platform.OS === "web") {
        const blob = await (await fetch(photo.uri)).blob();
        form.append("photo", blob, photo.name);
      } else {
        // React Native's FormData takes { uri, name, type } for files.
        form.append("photo", photo as unknown as Blob);
      }
    }
    const res = await fetch(`${API_URL}/api/mobile/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await token()}` },
      body: form,
    });
    const json = (await res.json().catch(() => null)) as ApiResult | null;
    return json ?? { ok: false, error: `Something went wrong (${res.status}). Please try again.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error. Please try again." };
  }
}
