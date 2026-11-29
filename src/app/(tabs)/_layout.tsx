import { NativeTabs } from "expo-router/native-tabs";
import { IS_DOER } from "@/lib/env";
import { usePalette } from "@/lib/theme";

/**
 * Real iOS tab bar (UITabBar). Done: Home, Tasks, Alerts, Account.
 * Doer: Jobs (open pool), My jobs, Earnings, Alerts, Account.
 */
export default function TabsLayout() {
  const c = usePalette();
  return (
    <NativeTabs tintColor={c.accent}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Label>{IS_DOER ? "Open jobs" : "Home"}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={IS_DOER ? { default: "tray", selected: "tray.fill" } : { default: "house", selected: "house.fill" }} md={IS_DOER ? "inbox" : "home"} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(tasks)">
        <NativeTabs.Trigger.Label>{IS_DOER ? "My jobs" : "Tasks"}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "checklist", selected: "checklist" }} md="checklist" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(earnings)" hidden={!IS_DOER}>
        <NativeTabs.Trigger.Label>Earnings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "dollarsign.circle", selected: "dollarsign.circle.fill" }} md="payments" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(alerts)">
        <NativeTabs.Trigger.Label>Alerts</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "bell", selected: "bell.fill" }} md="notifications" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(account)">
        <NativeTabs.Trigger.Label>Account</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} md="account_circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
