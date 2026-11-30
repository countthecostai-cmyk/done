import { DEMO, supabase } from "./supabase";

export const MAX_REQUEST_PHOTOS = 5;

export type PickedPhoto = { uri: string; type: string; name: string };

function ext(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "image/heic") return "heic";
  return "jpg";
}

function uuid(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Uploads the Customer's photos to request-photos/{userId}/... and returns
 * their paths in order. Photos are already shrunk by the picker.
 */
export async function uploadRequestPhotos(userId: string, photos: PickedPhoto[]): Promise<string[]> {
  if (DEMO || photos.length === 0) return [];
  const sb = supabase();
  const paths: string[] = [];
  for (const p of photos.slice(0, MAX_REQUEST_PHOTOS)) {
    const type = p.type || "image/jpeg";
    const path = `${userId}/${uuid()}.${ext(type)}`;
    const body = await (await fetch(p.uri)).arrayBuffer();
    const { error } = await sb.storage.from("request-photos").upload(path, body, { contentType: type, upsert: false });
    if (error) throw new Error("A photo didn't upload. Check your connection and tap Post again. Your request is saved.");
    paths.push(path);
  }
  return paths;
}

/** Signed links for showing a task's photos (only works for people who can see the task). */
export async function requestPhotoUrls(paths: string[] | undefined): Promise<string[]> {
  if (DEMO || !paths || paths.length === 0) return [];
  const { data } = await supabase().storage.from("request-photos").createSignedUrls(paths, 3600);
  return (data ?? []).map((d) => d.signedUrl).filter((u): u is string => Boolean(u));
}
