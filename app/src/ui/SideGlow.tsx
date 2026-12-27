import { memo, useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";
import { sideArcs } from "./level.ts";
import { colors } from "./theme.ts";

const attackMs = 90;
const decayMs = 420;
const strokes = [
  { width: 16, opacity: 0.16 },
  { width: 10, opacity: 0.3 },
  { width: 5, opacity: 1 },
];

const GlowArt = memo(function GlowArt({ size, radius }: { size: number; radius: number }) {
  return (
    <Svg width={size} height={size}>
      {strokes.map(({ width, opacity }) => (
        <Path key={width} d={sideArcs(size / 2, radius)} stroke={colors.red} strokeWidth={width} strokeOpacity={opacity} strokeLinecap="round" fill="none" />
      ))}
      <Path d={sideArcs(size / 2, radius)} stroke="#ffc2bd" strokeWidth={1.5} fill="none" />
    </Svg>
  );
});

export function SideGlow({ size, radius, intensity }: { size: number; radius: number; intensity: number }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const previous = useRef(0);

  useEffect(() => {
    const duration = intensity > previous.current ? attackMs : decayMs;
    previous.current = intensity;
    Animated.timing(opacity, { toValue: intensity, duration, useNativeDriver: true }).start();
  }, [intensity, opacity]);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <GlowArt size={size} radius={radius} />
    </Animated.View>
  );
}
