import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Keeps a half-written request on the phone, so nothing is lost if the app
 * closes, the user backs out, or the network drops while posting. Photos
 * are kept as their local file addresses.
 */
export interface RequestDraft {
  typeId: string;
  quantity: string;
  addonIds: string[];
  address: string;
  zip: string;
  description: string;
  offer: string;
  offerEdited: boolean;
  photos: { uri: string; type: string; name: string }[];
  savedAt: number;
}

const KEY = "done.request-draft.v1";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function loadDraft(): Promise<RequestDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as RequestDraft;
    if (!d || Date.now() - (d.savedAt ?? 0) > MAX_AGE_MS) return null;
    return d;
  } catch {
    return null;
  }
}

export async function saveDraft(d: Omit<RequestDraft, "savedAt">): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    // Storage full: posting still works, it just isn't saved.
  }
}

export async function clearDraft(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** The last address this customer used, so they don't retype it. */
const ADDRESS_KEY = "done.last-address.v1";
export async function loadLastAddress(): Promise<{ address: string; zip: string } | null> {
  try {
    const raw = await AsyncStorage.getItem(ADDRESS_KEY);
    return raw ? (JSON.parse(raw) as { address: string; zip: string }) : null;
  } catch {
    return null;
  }
}
export async function saveLastAddress(address: string, zip: string): Promise<void> {
  try {
    await AsyncStorage.setItem(ADDRESS_KEY, JSON.stringify({ address, zip }));
  } catch {
    // ignore
  }
}
