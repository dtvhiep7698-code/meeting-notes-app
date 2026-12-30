import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { appTitle } from "../edition.ts";
import { Logo } from "./Logo.tsx";
import { hatchPath } from "./shapes.ts";
import { colors, fonts } from "./theme.ts";
import { useLayoutSize } from "./useLayoutSize.ts";

const HeaderArt = memo(function HeaderArt({ width, height }: { width: number; height: number }) {
  const step = width * 0.74;
  const bottom = height - 2;
  const shelf = bottom - 14;
  return (
    <Svg width={width} height={height}>
      <Path d={`M0 0H${width}V${shelf}H${step + 14}L${step} ${bottom}H0z`} fill={colors.panel} />
      <Path d={`M8 ${bottom}V20L22 6H${step}l8 6H${width - 22}L${width - 8} 26V${shelf}`} stroke={colors.steelEdge} strokeWidth={1.5} fill="none" />
      <Path d={`M0 ${bottom}H${step}L${step + 14} ${shelf}H${width}`} stroke={colors.redDeep} strokeWidth={1.5} fill="none" />
      <Path d={hatchPath(step + 16, shelf + 3, Math.floor((width - step - 24) / 11), 10, 11)} fill={colors.redDeep} />
      <Path d={`M4 4h10L4 14z M${width - 4} 4h-10l10 10z`} fill={colors.red} />
      <Path d={hatchPath(width - 100, 3, 7, 5)} fill={colors.redDim} />
    </Svg>
  );
});

export function Header({ status, isBusy, tag }: { status: string; isBusy: boolean; tag: string }) {
  const { width, height, isMeasured, onLayout } = useLayoutSize();
  return (
    <View onLayout={onLayout} style={styles.header}>
      {isMeasured && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <HeaderArt width={width} height={height} />
        </View>
      )}
      <Logo width={62} />
      <View style={styles.text}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.title}>{appTitle}</Text>
        <Text numberOfLines={1} style={styles.subtitle}>TACTICAL AUDIO RECORDER</Text>
        <Text style={styles.tag}>{tag}</Text>
      </View>
      <Text accessibilityLiveRegion="polite" style={[styles.status, isBusy && styles.statusBusy]}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24 },
  text: { flex: 1, alignItems: "flex-start", gap: 2 },
  title: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 25, letterSpacing: 0.5 },
  subtitle: { color: colors.muted, fontFamily: fonts.condensed, fontSize: 13 },
  tag: { color: colors.muted, fontFamily: fonts.condensed, fontSize: 11, borderWidth: 1, borderColor: colors.steelEdge, borderRadius: 3, paddingHorizontal: 6 },
  status: { color: colors.red, backgroundColor: colors.redFaint, borderWidth: 1, borderColor: colors.redDeep, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 5, fontFamily: fonts.condensed, fontWeight: "700" },
  statusBusy: { color: colors.text, backgroundColor: colors.redDeep },
});
