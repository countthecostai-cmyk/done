import * as Haptics from "expo-haptics";
import { forwardRef, type ComponentRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { usePalette } from "@/lib/theme";
import { STATUS_LABELS, type TaskStatus } from "@/lib/shared/task-state-machine";

export function tap() {
  if (Platform.OS !== "web") void Haptics.selectionAsync();
}

export function Screen({
  children,
  refreshing,
  onRefresh,
  padded = true,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
}) {
  const c = usePalette();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: padded ? 16 : 0, paddingBottom: 48, gap: 12 }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  const c = usePalette();
  const base = { backgroundColor: c.surface, borderRadius: 16, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, gap: 8 };
  if (onPress) {
    return (
      <Pressable
        onPress={() => {
          tap();
          onPress();
        }}
        style={({ pressed }) => [base, style, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[base, style]}>{children}</View>;
}

export function H1({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <Text style={{ fontSize: 26, fontWeight: "700", color: c.text, letterSpacing: -0.4 }}>{children}</Text>;
}

export function H2({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <Text style={{ fontSize: 17, fontWeight: "600", color: c.text }}>{children}</Text>;
}

export function Body({ children, muted, style, onPress }: { children: ReactNode; muted?: boolean; style?: object; onPress?: () => void }) {
  const c = usePalette();
  return (
    <Text onPress={onPress} style={[{ fontSize: 15, lineHeight: 21, color: muted ? c.muted : c.text }, style]}>
      {children}
    </Text>
  );
}

export function Small({ children, muted = true }: { children: ReactNode; muted?: boolean }) {
  const c = usePalette();
  return <Text style={{ fontSize: 13, color: muted ? c.muted : c.text }}>{children}</Text>;
}

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: 8 }, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  kind = "primary",
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "danger" | "ghost";
  loading?: boolean;
  disabled?: boolean;
}) {
  const c = usePalette();
  const bg = kind === "primary" ? c.primary : kind === "danger" ? c.danger : kind === "secondary" ? c.surface2 : "transparent";
  const fg = kind === "primary" ? c.primaryText : kind === "danger" ? "#fff" : kind === "ghost" ? c.accent : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({
        backgroundColor: bg,
        borderRadius: 14,
        paddingVertical: 15,
        paddingHorizontal: 18,
        alignItems: "center",
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      })}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontSize: 16, fontWeight: "600" }}>{title}</Text>}
    </Pressable>
  );
}

export const Field = forwardRef<ComponentRef<typeof TextInput>, TextInputProps & { label?: string }>(function Field({ label, style, ...props }, ref) {
  const c = usePalette();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={{ fontSize: 13, fontWeight: "600", color: c.muted }}>{label}</Text> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={c.muted}
        style={[
          {
            backgroundColor: c.surface,
            borderColor: c.line,
            borderWidth: 1,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 13,
            fontSize: 16,
            color: c.text,
          },
          props.multiline ? { minHeight: 96, textAlignVertical: "top" } : null,
          style,
        ]}
        {...props}
      />
    </View>
  );
});

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "success" | "error" }) {
  const c = usePalette();
  const bg = tone === "success" ? c.successBg : tone === "error" ? c.warnBg : c.warnBg;
  const fg = tone === "success" ? c.success : tone === "error" ? c.danger : c.warn;
  return (
    <View style={{ backgroundColor: bg, borderRadius: 12, padding: 12 }}>
      <Text style={{ color: fg, fontSize: 14, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const c = usePalette();
  if (!children) return null;
  return <Text style={{ color: c.danger, fontSize: 14 }} accessibilityLiveRegion="polite">{children}</Text>;
}

const STATUS_TONE: Partial<Record<TaskStatus, "active" | "good" | "bad" | "wait">> = {
  matching: "wait",
  requested: "wait",
  accepted: "active",
  scheduled: "active",
  en_route: "active",
  arrived: "active",
  in_progress: "active",
  completed: "wait",
  payout_pending: "wait",
  payout_completed: "good",
  cancelled: "bad",
  refunded: "bad",
  disputed: "bad",
};

/** Short labels for chips (the long ones live in STATUS_LABELS). */
const SHORT: Partial<Record<TaskStatus, string>> = {
  completed: "Needs your OK",
  payout_completed: "Done",
};

export function StatusBadge({ status, doerView }: { status: TaskStatus; doerView?: boolean }) {
  const c = usePalette();
  const tone = STATUS_TONE[status] ?? "wait";
  const bg = tone === "good" ? c.successBg : tone === "bad" ? c.surface2 : tone === "active" ? c.accent : c.warnBg;
  const fg = tone === "good" ? c.success : tone === "bad" ? c.muted : tone === "active" ? "#fff" : c.warn;
  let label = SHORT[status] ?? STATUS_LABELS[status];
  if (doerView && status === "completed") label = "Awaiting customer";
  if (doerView && status === "matching") label = "Open";
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: 24, gap: 8 }}>
      <H2>{title}</H2>
      {body ? <Body muted style={{ textAlign: "center" }}>{body}</Body> : null}
      {children}
    </View>
  );
}

export function Loading() {
  const c = usePalette();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.bg, padding: 32 }}>
      <ActivityIndicator />
    </View>
  );
}

export function Divider() {
  const c = usePalette();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginVertical: 4 }} />;
}

export function KV({ k, v }: { k: string; v: ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between" }}>
      <Small>{k}</Small>
      {typeof v === "string" ? <Body>{v}</Body> : v}
    </Row>
  );
}

/** Native confirm sheet (window.confirm on the web preview). */
export function confirmAsk(title: string, message: string | undefined, okText: string, destructive = true): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(typeof window !== "undefined" && window.confirm(message ? `${title}\n\n${message}` : title));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: "Not now", style: "cancel", onPress: () => resolve(false) },
      { text: okText, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
    ]);
  });
}

/** Native alert (window.alert on the web preview). */
export function showAlert(title: string, message?: string) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

/** A tick box with its own text (used for "I agree" confirmations). */
export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const c = usePalette();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => {
        tap();
        onChange(!checked);
      }}
      style={{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 4 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          marginTop: 1,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: checked ? c.primary : c.muted,
          backgroundColor: checked ? c.primary : "transparent",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <Text style={{ color: c.primaryText, fontSize: 14, fontWeight: "800", lineHeight: 16 }}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? <Text style={{ color: c.text, fontSize: 14, lineHeight: 20 }}>{children}</Text> : children}
      </View>
    </Pressable>
  );
}
