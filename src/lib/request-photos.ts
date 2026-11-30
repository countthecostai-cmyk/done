"use client";

import { createClient } from "@/lib/supabase/client";

export const MAX_REQUEST_PHOTOS = 5;
const MAX_EDGE = 1600;

/**
 * Shrinks a phone photo (often 4-12 MB) to a JPEG about 1600px on its long
 * edge, so uploads are quick on a weak signal. Falls back to the original
 * file when the browser can't decode it (for example HEIC on some desktops).
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ?? file;
  } catch {
    return file;
  }
}

function extFor(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "image/heic") return "heic";
  return "jpg";
}

/**
 * Uploads the photos to request-photos/{userId}/... and returns their paths,
 * in order. Throws a friendly error if any upload fails.
 */
export async function uploadRequestPhotos(userId: string, files: File[]): Promise<string[]> {
  if (files.length === 0) return [];
  const supabase = createClient();
  const paths: string[] = [];
  for (const file of files.slice(0, MAX_REQUEST_PHOTOS)) {
    const blob = await shrinkPhoto(file);
    const type = blob.type || "image/jpeg";
    const path = `${userId}/${crypto.randomUUID()}.${extFor(type)}`;
    const { error } = await supabase.storage
      .from("request-photos")
      .upload(path, blob, { contentType: type, upsert: false });
    if (error) {
      throw new Error("A photo didn't upload. Check your connection and try again. Your request is saved.");
    }
    paths.push(path);
  }
  return paths;
}
