import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Polygon, Stop } from "react-native-svg";
import { Icon, type IconName } from "./Icon.tsx";
import { cutPoints, hatchPath } from "./shapes.ts";
import { colors, fonts } from "./theme.ts";
import { useLayoutSize } from "./useLayoutSize.ts";

const inset = 8;

const ButtonArt = memo(function ButtonArt({ width, height }: { width: number; height: number }) {
  const right = width - 1;
  const bottom = height - 1;
  const plate = Math.min(110, width * 0.28);
  const innerRight = width - inset;
  const innerBottom = height - inset;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="buttonFace" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#7d1518" />
          <Stop offset="0.5" stopColor={colors.redPanel} />
          <Stop offset="1" stopColor="#6d1215" />
        </LinearGradient>
      </Defs>
      <Polygon points={cutPoints(1, 3, right, height - 3, 13)} fill="#19191b" stroke={colors.steelEdge} strokeWidth={1.5} />
      <Path d={`M14 1H${plate}l8 8H8V14z M${width - plate} ${bottom}H${width - 14}l6 -13v-6h-${plate - 8}z`} fill={colors.steel} />
      <Path d={`M${width - plate} 1H${width - 14}l12 12h-${plate - 6}z M14 ${bottom}H${plate}l8 -12H2z`} fill={colors.steel} />
      <Path d={`M1 ${height * 0.34}l5 4v${height * 0.32 - 8}l-5 4 M${right} ${height * 0.34}l-5 4v${height * 0.32 - 8}l5 4`} stroke={colors.steelEdge} strokeWidth={2} fill="none" />
      <Polygon points={cutPoints(inset, inset, innerRight, innerBottom, 9)} fill="none" stroke={colors.red} strokeOpacity={0.28} strokeWidth={7} />
      <Polygon points={cutPoints(inset, inset, innerRight, innerBottom, 9)} fill="url(#buttonFace)" stroke={colors.red} strokeWidth={2} />
      <Path
        d={`M18 ${inset + 18}V${inset + 8}H30 M${width - 30} ${inset + 8}H${width - 18}V${inset + 18} M${width - 18} ${height - inset - 18}V${height - inset - 8}H${width - 30} M30 ${height - inset - 8}H18V${height - inset - 18}`}
        stroke={colors.red}
        strokeWidth={2}
        fill="none"
      />
      <Path d={hatchPath(38, inset + 4, 6)} fill={colors.red} fillOpacity={0.55} />
      <Path d={hatchPath(width - 96, height - inset - 11, 6)} fill={colors.red} fillOpacity={0.55} />
    </Svg>
  );
});

export function TacticalButton({ label, icon, onPress, disabled = false }: {
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { width, height, isMeasured, onLayout } = useLayoutSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onLayout={onLayout}
      style={({ pressed }) => [styles.button, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      {isMeasured && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <ButtonArt width={width} height={height} />
        </View>
      )}
      <Icon name={icon} size={32} color={icon === "record" ? colors.red : colors.text} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ label, icon, onPress, disabled = false, active = false }: {
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]}
    >
      <Icon name={icon} size={26} color={active ? colors.red : colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 78, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  label: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 25, letterSpacing: 0.5 },
  iconButton: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
});
