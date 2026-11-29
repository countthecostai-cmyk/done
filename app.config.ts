import type { ExpoConfig } from "expo/config";

/**
 * One codebase, two App Store apps:
 *   APP_VARIANT=done (default)  -> "Done", local help on demand
 *   APP_VARIANT=doer            -> "Doer", for locals who earn doing the jobs
 * Both talk to the same Supabase backend as the websites, through the
 * matching website's /api/mobile routes.
 */
const variant = process.env.APP_VARIANT === "doer" ? "doer" : "done";

const VARIANTS = {
  done: {
    name: "Done",
    slug: "done-customer",
    scheme: "done",
    bundleId: "com.countthecost.done",
    bg: "#0E1116",
    apiUrl: "https://done-tau-roan.vercel.app",
    tagline: "Need something done? There's a Doer for that.",
  },
  doer: {
    name: "Doer",
    slug: "done-doer",
    scheme: "doer",
    bundleId: "com.countthecost.doer",
    bg: "#2E5BFF",
    apiUrl: "https://doer-virid.vercel.app",
    tagline: "Earn doing local jobs near you.",
  },
} as const;

const v = VARIANTS[variant];

// Set after `eas init` (links each app to an Expo project for push alerts
// and cloud builds). Push alerts stay off until this is set.
const easProjectId =
  variant === "doer" ? process.env.EAS_PROJECT_ID_DOER : process.env.EAS_PROJECT_ID_DONE;

const config: ExpoConfig = {
  name: v.name,
  slug: v.slug,
  scheme: v.scheme,
  version: "1.0.0",
  orientation: "portrait",
  icon: `./assets/brand/${variant}-icon.png`,
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: v.bundleId,
    supportsTablet: false,
    buildNumber: "1",
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription:
        variant === "doer"
          ? "Doer uses the camera to take a photo of finished work as proof of completion."
          : "Done uses the camera so you can add photos of the job to your request.",
      NSPhotoLibraryUsageDescription:
        variant === "doer"
          ? "Doer lets you choose a photo of finished work as proof of completion."
          : "Done lets you choose photos of the job to add to your request.",
    },
  },
  android: {
    package: v.bundleId,
    adaptiveIcon: { backgroundColor: v.bg, foregroundImage: `./assets/brand/${variant}-splash.png` },
  },
  web: { favicon: `./assets/brand/${variant}-favicon.png`, bundler: "metro", output: "single" },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-web-browser",
    "expo-font",
    "expo-image",
    [
      "expo-splash-screen",
      {
        image: `./assets/brand/${variant}-splash.png`,
        imageWidth: 160,
        backgroundColor: v.bg,
        dark: { image: `./assets/brand/${variant}-splash.png`, backgroundColor: v.bg },
      },
    ],
    ["expo-notifications", { color: v.bg }],
    [
      "expo-image-picker",
      {
        photosPermission: "Choose a photo of finished work as proof of completion.",
        cameraPermission: "Take a photo of finished work as proof of completion.",
      },
    ],
  ],
  experiments: {
    typedRoutes: false,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
  extra: {
    variant,
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? v.apiUrl,
    tagline: v.tagline,
    ...(easProjectId ? { eas: { projectId: easProjectId } } : {}),
  },
};

export default config;
