"use client";

/**
 * Keeps a half-written task request on this device, so nothing is lost if
 * the Customer has to sign in first, closes the tab, or the network drops.
 * Text fields go to localStorage; photos (Blobs) go to IndexedDB, which
 * stores files natively. Every call is wrapped: private windows and full
 * storage must never break posting.
 */

export interface RequestDraft {
  taskTypeId: string;
  quantity: number;
  addonIds: string[];
  address: string;
  zip: string;
  description: string;
  offer: string;
  /** True once the Customer typed their own offer (don't overwrite it with suggestions). */
  offerEdited: boolean;
  /** The Customer ticked "this task is exactly what I need" (optional: older drafts lack it). */
  scopeAck?: boolean;
  savedAt: number;
}

const KEY = "done.request-draft.v1";
const DB = "done-request-draft";
const STORE = "photos";
/** Drafts older than a week are stale. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function loadDraft(): RequestDraft | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as RequestDraft;
    if (!d || typeof d !== "object" || Date.now() - (d.savedAt ?? 0) > MAX_AGE_MS) return null;
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(d: Omit<RequestDraft, "savedAt">): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    // Storage full or blocked: the form still works, it just won't be saved.
  }
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (!("indexedDB" in window)) return resolve(null);
      const req = window.indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePhotos(files: File[]): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(
        files.map((f) => ({ name: f.name, type: f.type, blob: f })),
        "current"
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

export async function loadPhotos(): Promise<File[]> {
  const db = await openDb();
  if (!db) return [];
  const rows = await new Promise<{ name: string; type: string; blob: Blob }[]>((resolve) => {
    try {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get("current");
      req.onsuccess = () => resolve((req.result as { name: string; type: string; blob: Blob }[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
  db.close();
  return rows.map((r) => new File([r.blob], r.name, { type: r.type }));
}

export async function clearDraft(): Promise<void> {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  await savePhotos([]);
}
