import { memo, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Path, Text as SvgText } from "react-native-svg";
import type { Strings } from "../i18n/strings.ts";
import type { Meter } from "../meter.ts";
import { SideGlow } from "./SideGlow.tsx";
import { gaugeBars } from "./gaugeBars.ts";
import { arcPath, floorDb, glowIntensity, levelRatio, sideArcs } from "./level.ts";
import { barsPath } from "./shapes.ts";
import { colors, fonts } from "./theme.ts";
import { useLayoutSize } from "./useLayoutSize.ts";

const size = 244;
const center = size / 2;
const dialRadius = 92;
const sideRadius = 110;
const startDegrees = -135;
const fullSweep = 270;
const liveSize = 200;
const liveCenter = liveSize / 2;
const sideHeight = 60;
const sideGap = 14;
const waveCenter = liveCenter - 12;
const equalizerBase = liveCenter + 48;
const tickDegrees = Array.from({ length: 55 }, (_, index) => startDegrees + index * 5);
const labels = [0, 1, 2, 3].map((step) => ({ db: floorDb + step * 20, degrees: startDegrees + step * 90 }));

function pointAt(radius: number, degrees: number) {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return { x: center + radius * Math.cos(radians), y: center + radius * Math.sin(radians) };
}

function ticks(degreesList: number[], outer: number, length: number): string {
  return degreesList
    .map((degrees) => {
      const from = pointAt(outer, degrees);
      const to = pointAt(outer - length, degrees);
      return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
    })
    .join("");
}

const Dial = memo(function Dial({ width }: { width: number }) {
  const left = width / 2 - center;
  const columns = Math.floor(width / 36);
  const grid = [
    ...Array.from({ length: columns + 1 }, (_, index) => `M${width / 2 + (index - Math.floor(columns / 2)) * 36} 8V${size - 8}`),
    ...[-2, -1, 0, 1, 2].map((row) => `M0 ${center + row * 44}H${width}`),
  ].join("");
  return (
    <Svg width={width} height={size}>
      <Path d={grid} stroke={colors.redFaint} strokeWidth={1} />
      <Path d={`M4 ${center + 44}h10m-5 -5v10 M${width - 14} ${center + 44}h10m-5 -5v10`} stroke={colors.redDeep} strokeWidth={1.5} />
      <G x={left}>
        <Circle cx={center} cy={center} r={dialRadius + 8} fill={colors.background} />
        <Circle cx={center} cy={center} r={dialRadius} fill="#100b0c" stroke={colors.line} strokeWidth={1} />
        <Path d={sideArcs(center, sideRadius)} stroke={colors.redDim} strokeWidth={3} fill="none" />
        <Path d={ticks([...tickDegrees.filter((degrees) => Math.abs(degrees) >= 45 && Math.abs(degrees) <= 135)], sideRadius - 3, 5)} stroke={colors.redDim} strokeWidth={1} />
        <Path d={arcPath(center, dialRadius, startDegrees, fullSweep)} stroke="#4c4c52" strokeWidth={7} fill="none" />
        <Path d={ticks(tickDegrees, dialRadius - 8, 5)} stroke={colors.muted} strokeWidth={1} />
        <Path d={ticks(labels.map(({ degrees }) => degrees), dialRadius - 8, 10)} stroke={colors.text} strokeWidth={2} />
        <Path d={`M${center} ${center + dialRadius - 5}l5 9h-10z`} fill={colors.red} />
        {labels.map(({ db, degrees }) => {
          const { x, y } = pointAt(62, degrees);
          return <SvgText key={db} x={x} y={y + 4} fill={colors.muted} fontSize={10} textAnchor="middle">{String(db)}</SvgText>;
        })}
      </G>
    </Svg>
  );
});

export function LevelGauge({ meter, isRecording, strings }: { meter: Meter; isRecording: boolean; strings: Strings["gauge"] }) {
  const { levelDb, history } = useSyncExternalStore(meter.subscribe, meter.read);
  const { width, isMeasured, onLayout } = useLayoutSize();
  const ratio = isRecording ? levelRatio(levelDb) : 0;
  const levels = Array.from({ length: gaugeBars }, (_, index) => history[history.length - gaugeBars + index] ?? 0);
  const middle = width / 2;
  const dialWave = levels.map((level, index) => ({
    x: liveCenter - 48 + index * 4,
    center: waveCenter,
    height: 3 + level * 58 * Math.sin((Math.PI * (index + 1)) / (gaugeBars + 1)),
  }));
  const equalizer = levels.slice(-11).map((level, index) => {
    const height = 3 + level * 22;
    return { x: liveCenter - 30 + index * 6, center: equalizerBase - height / 2, height };
  });
  const outerCount = Math.min(18, Math.max(0, Math.floor((middle - sideRadius - 24) / 6)));
  const sideWidth = outerCount * 6;
  const sideWave = (isMirrored: boolean) => barsPath(Array.from({ length: outerCount }, (_, index) => ({
    x: isMirrored ? sideWidth - 2 - index * 6 : 2 + index * 6,
    center: sideHeight / 2,
    height: 3 + (levels[gaugeBars - 1 - index] ?? 0) * 54 * (1 - index / outerCount),
  })));
  const waveColor = isRecording ? colors.red : colors.redDim;

  return (
    <View onLayout={onLayout} style={styles.wrap} accessible accessibilityLabel={isRecording && levelDb !== null ? strings.level(levelDb.toFixed(0)) : strings.off}>
      {isMeasured && (
        <>
          <Dial width={width} />
          <View pointerEvents="none" style={[styles.glow, { left: middle - center }]}>
            <SideGlow size={size} radius={sideRadius} intensity={glowIntensity(ratio)} />
          </View>
          {outerCount > 0 && [true, false].map((isMirrored) => (
            <Svg key={String(isMirrored)} width={sideWidth} height={sideHeight} style={[styles.live, { top: center - sideHeight / 2, left: isMirrored ? middle - sideRadius - sideGap - sideWidth : middle + sideRadius + sideGap }]}>
              <Path d={sideWave(isMirrored)} stroke={isRecording ? colors.redDeep : colors.redDim} strokeWidth={2.5} />
            </Svg>
          ))}
          <Svg width={liveSize} height={liveSize} style={[styles.live, { top: center - liveCenter, left: middle - liveCenter }]}>
            {ratio > 0.01 && (
              <Path d={arcPath(liveCenter, dialRadius, startDegrees, fullSweep * ratio)} stroke={colors.red} strokeWidth={7} fill="none" />
            )}
            <Path d={barsPath(dialWave)} stroke={waveColor} strokeWidth={2.5} />
            <Path d={barsPath(equalizer)} stroke={waveColor} strokeWidth={4} strokeDasharray="3 1.5" />
          </Svg>
        </>
      )}
      <Text style={styles.value}>{isRecording && levelDb !== null ? `${levelDb.toFixed(0)} dB` : strings.waiting}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: size, alignItems: "center" },
  live: { position: "absolute" },
  glow: { position: "absolute", top: 0, width: size, height: size },
  value: { position: "absolute", top: center + 54, color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 16 },
});
