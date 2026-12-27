import { type ReactNode, memo } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Path, Polygon } from "react-native-svg";
import { cutPoints, hatchPath } from "./shapes.ts";
import { colors } from "./theme.ts";
import { useLayoutSize } from "./useLayoutSize.ts";

type Tone = "neutral" | "alert";

const PanelArt = memo(function PanelArt({ width, height, tone, cut }: { width: number; height: number; tone: Tone; cut: number }) {
  const right = width - 2;
  const bottom = height - 2;
  const corner = cut + 14;
  const isAlert = tone === "alert";
  const notch = Math.min(150, width * 0.36);
  return (
    <Svg width={width} height={height}>
      <Polygon points={cutPoints(2, 2, right, bottom, cut)} fill={isAlert ? "#260b0c" : colors.panel} stroke={isAlert ? colors.redDeep : colors.steelEdge} strokeWidth={1.5} />
      {isAlert ? (
        <>
          <Path d={hatchPath(corner + 6, 3, Math.floor((width - 2 * corner - 18) / 9), 5)} fill={colors.redDim} />
          <Path d={hatchPath(corner + 6, bottom - 6, Math.floor((width - 2 * corner - 18) / 9), 5)} fill={colors.redDim} />
          <Path
            d={`M2 ${corner}V${cut + 2}L${cut + 2} 2H${corner} M${width - corner} 2H${right - cut}L${right} ${cut + 2}V${corner} M${right} ${height - corner}V${bottom - cut}L${right - cut} ${bottom}H${width - corner} M${corner} ${bottom}H${cut + 2}L2 ${bottom - cut}V${height - corner}`}
            stroke={colors.red}
            strokeWidth={3}
            fill="none"
          />
        </>
      ) : (
        <>
          <Polygon points={cutPoints(6, 6, width - 6, height - 6, cut - 2)} fill="none" stroke="#232327" strokeWidth={1} />
          <Path d={`M${right - notch} 2h${notch - 62}l-7 7h${-(notch - 76)}z`} fill={colors.red} />
          <Path d={hatchPath(right - 62, 2, 5)} fill={colors.redDeep} />
          <Path d={`M2 ${height * 0.35}V${height * 0.65} M${right} ${height * 0.35}V${height * 0.65}`} stroke={colors.steelEdge} strokeWidth={4} />
        </>
      )}
    </Svg>
  );
});

export function CutPanel({ children, tone = "neutral", cut = 14, style }: {
  children: ReactNode;
  tone?: Tone;
  cut?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { width, height, isMeasured, onLayout } = useLayoutSize();
  return (
    <View onLayout={onLayout} style={[styles.panel, style]}>
      {isMeasured && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <PanelArt width={width} height={height} tone={tone} cut={cut} />
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ panel: { padding: 16 } });
