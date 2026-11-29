import { Stack } from "expo-router";
import { usePalette } from "@/lib/theme";

/** Each tab keeps its own native navigation stack and large title. */
export default function TabStack() {
  const c = usePalette();
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerTransparent: false,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        headerStyle: { backgroundColor: c.bg },
        contentStyle: { backgroundColor: c.bg },
      }}
    />
  );
}
