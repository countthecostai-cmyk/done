import { useColorScheme } from "react-native";
import { VARIANT } from "./env";

/** Full Stop brand colors (same values as the websites' brand/Mark.tsx). */
export const BRAND = {
  ink: "#0E1116",
  cobalt: "#2E5BFF",
  cobaltLight: "#5B82FF",
  amber: "#FFC53D",
  white: "#FFFFFF",
} as const;

export const ACCENT = VARIANT === "doer" ? BRAND.cobalt : BRAND.ink;
export const DOT = VARIANT === "doer" ? BRAND.amber : BRAND.cobaltLight;

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
  line: string;
  primary: string;
  primaryText: string;
  accent: string;
  danger: string;
  success: string;
  warn: string;
  warnBg: string;
  successBg: string;
};

const light: Palette = {
  bg: "#F5F6F8",
  surface: "#FFFFFF",
  surface2: "#EEF0F3",
  text: "#0E1116",
  muted: "#5D6470",
  line: "#E2E5EA",
  primary: VARIANT === "doer" ? BRAND.cobalt : BRAND.ink,
  primaryText: "#FFFFFF",
  accent: BRAND.cobalt,
  danger: "#C62828",
  success: "#1B7F4B",
  warn: "#8A5A00",
  warnBg: "#FFF4DB",
  successBg: "#E5F6EC",
};

const dark: Palette = {
  bg: "#0D0F13",
  surface: "#16191F",
  surface2: "#1E222A",
  text: "#ECEEF2",
  muted: "#9AA1AD",
  line: "#272B33",
  primary: VARIANT === "doer" ? BRAND.cobalt : "#ECEEF2",
  primaryText: VARIANT === "doer" ? "#FFFFFF" : "#0E1116",
  accent: BRAND.cobaltLight,
  danger: "#FF6B6B",
  success: "#4CC38A",
  warn: "#FFC53D",
  warnBg: "#2A2210",
  successBg: "#10261A",
};

export function usePalette(): Palette {
  return useColorScheme() === "dark" ? dark : light;
}
