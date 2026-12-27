import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { G, Path } from "react-native-svg";
import { colors } from "./theme.ts";
import { useLayoutSize } from "./useLayoutSize.ts";

const railWidth = 18;

const Rail = memo(function Rail({ height, isMirrored }: { height: number; isMirrored: boolean }) {
  const middle = height * 0.5;
  const reach = Math.min(110, height * 0.2);
  return (
    <Svg width={railWidth} height={height}>
      <G transform={isMirrored ? `translate(${railWidth} 0) scale(-1 1)` : undefined}>
        <Path d={`M6 0V${middle - reach - 12}L14 ${middle - reach + 6}V${middle + reach - 6}L6 ${middle + reach + 12}V${height}`} stroke={colors.redDeep} strokeWidth={1.5} fill="none" />
        <Path d={`M10 24V${middle - reach - 40} M10 ${middle + reach + 40}V${height - 24}`} stroke={colors.redDim} strokeWidth={1} />
        <Path d={`M0 ${middle - reach + 2}L10 ${middle - reach + 22}V${middle + reach - 22}L0 ${middle + reach - 2}z`} fill={colors.steel} stroke={colors.steelEdge} strokeWidth={1} />
        <Path d={Array.from({ length: 7 }, (_, index) => `M1 ${middle - 34 + index * 10}l6 -6v5l-6 6z`).join("")} fill={colors.redDeep} />
      </G>
    </Svg>
  );
});

export function ScreenFrame() {
  const { height, isMeasured, onLayout } = useLayoutSize();
  return (
    <View pointerEvents="none" onLayout={onLayout} style={styles.frame}>
      {isMeasured && (
        <>
          <Rail height={height} isMirrored={false} />
          <Rail height={height} isMirrored />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, flexDirection: "row", justifyContent: "space-between" },
});
