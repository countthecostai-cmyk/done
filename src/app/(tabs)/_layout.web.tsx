import { Tabs } from "expo-router/js-tabs";
import Svg, { Path } from "react-native-svg";
import { IS_DOER } from "@/lib/env";
import { usePalette } from "@/lib/theme";

/**
 * Web preview only. The iPhone build uses the native UITabBar in
 * _layout.tsx; this bottom bar mirrors it so the browser preview looks
 * like the phone.
 */
const ICONS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  tray: "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  money: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3 6.5c0-1.4-1.3-2.5-3-2.5s-3 1-3 2.3c0 3 6 1.7 6 4.7 0 1.3-1.3 2.5-3 2.5s-3-1.1-3-2.5M12 5.5v1.5m0 10v1.5",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zm4 4a2 2 0 0 0 4 0",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0",
};

function icon(name: string) {
  return function TabIcon({ color }: { color: unknown }) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={String(color)} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <Path d={ICONS[name]} />
      </Svg>
    );
  };
}

export default function TabsLayout() {
  const c = usePalette();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.accent, tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line } }}>
      <Tabs.Screen name="(home)" options={{ title: IS_DOER ? "Open jobs" : "Home", tabBarIcon: icon(IS_DOER ? "tray" : "home") }} />
      <Tabs.Screen name="(tasks)" options={{ title: IS_DOER ? "My jobs" : "Tasks", tabBarIcon: icon("list") }} />
      <Tabs.Screen name="(earnings)" options={{ title: "Earnings", tabBarIcon: icon("money"), href: IS_DOER ? undefined : null }} />
      <Tabs.Screen name="(alerts)" options={{ title: "Alerts", tabBarIcon: icon("bell") }} />
      <Tabs.Screen name="(account)" options={{ title: "Account", tabBarIcon: icon("person") }} />
    </Tabs>
  );
}
