import { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Circle, G, Rect } from "react-native-svg";
import { BRAND } from "@/lib/theme";
import type { Variant } from "@/lib/env";

/**
 * Full Stop mark (same geometry as the websites' brand/Mark.tsx): a
 * lowercase d. Done puts the dot after it as a period; Doer puts it on
 * top, so the d reads as a person ready to go.
 */
export function Mark({ variant, size = 56, tile = true }: { variant: Variant; size?: number; tile?: boolean }) {
  const isDoer = variant === "doer";
  const bg = isDoer ? BRAND.cobalt : BRAND.ink;
  const dot = isDoer ? BRAND.amber : BRAND.cobaltLight;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={isDoer ? "Doer" : "Done"}>
      {tile && <Rect width={100} height={100} rx={22} fill={bg} />}
      <G transform={isDoer ? "translate(8,3)" : "translate(-1.5,-6)"}>
        <Circle cx={42} cy={60} r={17} fill="none" stroke={BRAND.white} strokeWidth={11} />
        <Rect x={53.5} y={30} width={11} height={52.5} rx={5.5} fill={BRAND.white} />
        {isDoer ? <Circle cx={59} cy={18} r={7.6} fill={dot} /> : <Circle cx={77.5} cy={76} r={6.6} fill={dot} />}
      </G>
    </Svg>
  );
}

/**
 * Loading screen mark. Done: three typing dots collapse into one period.
 * Doer: the head dot hops like someone getting up to go. Same motion as
 * the websites' BrandLoader.
 */
export function BrandLoader({ variant, size = 96 }: { variant: Variant; size?: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.cubic), useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [t]);

  const isDoer = variant === "doer";
  const bg = isDoer ? BRAND.cobalt : BRAND.ink;
  const dotColor = isDoer ? BRAND.amber : BRAND.cobaltLight;
  const u = size / 100;

  const letter = (
    <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute" }}>
      <Rect width={100} height={100} rx={22} fill={bg} />
      <G transform={isDoer ? "translate(8,3)" : "translate(-6,-6)"}>
        <Circle cx={42} cy={60} r={17} fill="none" stroke={BRAND.white} strokeWidth={11} />
        <Rect x={53.5} y={30} width={11} height={52.5} rx={5.5} fill={BRAND.white} />
      </G>
    </Svg>
  );

  const dotStyle = (d: number) => ({
    position: "absolute" as const,
    width: d * u,
    height: d * u,
    borderRadius: (d * u) / 2,
    backgroundColor: dotColor,
  });

  if (isDoer) {
    const hop = t.interpolate({ inputRange: [0, 0.25, 0.45, 0.6, 1], outputRange: [0, -10 * u, 0, -3 * u, 0] });
    return (
      <View style={{ width: size, height: size }} accessibilityLabel="Loading">
        {letter}
        <Animated.View style={[dotStyle(15.2), { left: (67 - 7.6) * u, top: (21 - 7.6) * u, transform: [{ translateY: hop }] }]} />
      </View>
    );
  }

  // Done: three dots at x=70,81,92 (after translate) slide into one period.
  const xs = [70, 81, 92];
  return (
    <View style={{ width: size, height: size }} accessibilityLabel="Loading">
      {letter}
      {xs.map((x, i) => {
        const shift = t.interpolate({
          inputRange: [0, 0.35, 0.6, 0.85, 1],
          outputRange: [0, 0, (xs[0] + 1.5 - x) * u, (xs[0] + 1.5 - x) * u, 0],
        });
        const scale = t.interpolate({
          inputRange: [0, 0.15 + i * 0.07, 0.25 + i * 0.07, 0.6, 0.75, 1],
          outputRange: [1, 1.25, 1, i === 0 ? 1.5 : 1, i === 0 ? 1.5 : 1, 1],
        });
        const opacity = i === 0 ? 1 : t.interpolate({ inputRange: [0, 0.55, 0.6, 0.9, 1], outputRange: [1, 1, 0, 0, 1] });
        return (
          <Animated.View
            key={x}
            style={[dotStyle(8.8), { left: (x - 4.4) * u, top: (71 - 4.4) * u, opacity, transform: [{ translateX: shift }, { scale }] }]}
          />
        );
      })}
    </View>
  );
}
