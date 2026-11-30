import { useEffect, useRef } from "react";
import { Animated, Text, View } from "react-native";
import { Card } from "@/components/ui";
import type { TaskStatus } from "@/lib/shared/task-state-machine";
import { usePalette } from "@/lib/theme";

// DoorDash-style progress for one task. The screens already reload on every
// realtime status change, so this just re-renders with the new status.

const STEPS = ["Requested", "Matched", "On the way", "Arrived", "Working", "Done"];

const STEP_FOR_STATUS: Partial<Record<TaskStatus, number>> = {
  requested: 0,
  matching: 0,
  quoted: 0,
  accepted: 1,
  scheduled: 1,
  en_route: 2,
  arrived: 3,
  in_progress: 4,
  completed: 5,
  payout_pending: 5,
  payout_completed: 5,
};

const HEADLINE: Partial<Record<TaskStatus, [string, string]>> = {
  // [requester, doer]
  requested: ["Request sent", "Open job"],
  matching: ["Finding your Doer", "Open job"],
  quoted: ["Your Doer sent a quote", "Quote sent"],
  accepted: ["Your Doer is booked", "You're booked"],
  scheduled: ["Your Doer is booked", "You're booked"],
  en_route: ["Your Doer is on the way", "You're on the way"],
  arrived: ["Your Doer has arrived", "You've arrived"],
  in_progress: ["Your job is underway", "Job underway"],
  completed: ["Job done", "Job done"],
  payout_pending: ["Job done", "Job done, payout on its way"],
  payout_completed: ["Job done", "Job done and paid"],
};

export function LiveTracker({ status, doerView }: { status: TaskStatus; doerView?: boolean }) {
  const c = usePalette();
  const current = STEP_FOR_STATUS[status];
  const pulse = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const finished = current === STEPS.length - 1;

  useEffect(() => {
    if (current === undefined) return;
    Animated.timing(width, { toValue: current / (STEPS.length - 1), duration: 600, useNativeDriver: false }).start();
  }, [current, width]);

  useEffect(() => {
    if (finished || current === undefined) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [finished, current, pulse]);

  if (current === undefined) return null; // cancelled, expired, disputed…

  const headline = HEADLINE[status]?.[doerView ? 1 : 0] ?? "";
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessibilityRole="header">
        {!finished && (
          <Animated.View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: c.accent,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }),
            }}
          />
        )}
        <Text style={{ fontSize: 18, fontWeight: "800", color: c.text }} accessibilityLiveRegion="polite">
          {headline}
        </Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: "hidden" }}>
        <Animated.View
          style={{
            height: 6,
            borderRadius: 3,
            backgroundColor: c.accent,
            width: width.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
          }}
        />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {STEPS.map((label, i) => {
          const done = i < current || (finished && i === current);
          const active = i === current && !finished;
          return (
            <View key={label} style={{ alignItems: "center", flex: 1, gap: 4 }}>
              <View
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: done ? c.accent : c.surface,
                  borderWidth: done ? 0 : active ? 2 : 1,
                  borderColor: active ? c.accent : c.line,
                }}
              >
                <Text style={{ fontSize: 10, fontWeight: "700", color: done ? "#fff" : active ? c.accent : c.muted }}>
                  {done ? "✓" : i + 1}
                </Text>
              </View>
              <Text
                style={{ fontSize: 10, textAlign: "center", color: active ? c.text : c.muted, fontWeight: active ? "700" : "400" }}
              >
                {label}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}
