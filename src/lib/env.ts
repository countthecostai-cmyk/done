import Constants from "expo-constants";

const extra = (Constants.expoConfig?.extra ?? {}) as {
  variant?: string;
  apiUrl?: string;
  tagline?: string;
  eas?: { projectId?: string };
};

export type Variant = "done" | "doer";
export const VARIANT: Variant = extra.variant === "doer" ? "doer" : "done";
export const IS_DOER = VARIANT === "doer";
/** The matching website: Done's for the Done app, Doer's for the Doer app. */
export const API_URL = (extra.apiUrl ?? "https://done-tau-roan.vercel.app").replace(/\/$/, "");
export const TAGLINE = extra.tagline ?? "";
export const EAS_PROJECT_ID = extra.eas?.projectId;
export const APP_NAME = IS_DOER ? "Doer" : "Done";
