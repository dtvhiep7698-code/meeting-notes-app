import { memo, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { G, Polygon, Rect } from "react-native-svg";
import { formatDuration } from "../format.ts";
import type { Strings } from "../i18n/strings.ts";
import type { Meter } from "../meter.ts";
import { segmentsOf } from "./level.ts";
import { colors } from "./theme.ts";

const shapes: Record<string, string> = {
  a: "4,1 20,1 17,5 7,5",
  b: "21,2 21,18 17,16 17,6",
  c: "21,20 21,36 17,32 17,22",
  d: "4,37 7,33 17,33 20,37",
  e: "3,20 7,22 7,32 3,36",
  f: "3,2 7,6 7,16 3,18",
  g: "5,19 7,17 17,17 19,19 17,21 7,21",
};
const digitWidth = 26;
const colonWidth = 12;

const Digits = memo(function Digits({ text, active }: { text: string; active: boolean }) {
  const color = active ? colors.red : "#b3322b";
  let x = 0;
  const cells = [...text].map((character, index) => {
    const start = x;
    x += character === ":" ? colonWidth : digitWidth;
    return { character, start, index };
  });
  return (
      <Svg width={x * 1.05} height={40} viewBox={`0 0 ${x} 38`}>
        {cells.map(({ character, start, index }) => (
          <G key={index} x={start}>
            {character === ":" ? (
              <>
                <Rect x={4} y={11} width={4} height={4} fill={color} />
                <Rect x={4} y={24} width={4} height={4} fill={color} />
              </>
            ) : (
              Object.entries(shapes).map(([name, points]) => (
                <Polygon key={name} points={points} fill={segmentsOf(character).includes(name) ? color : "#1d0f10"} />
              ))
            )}
          </G>
        ))}
      </Svg>
  );
});

export function SegmentClock({ meter, active, strings }: { meter: Meter; active: boolean; strings: Strings["clock"] }) {
  const { elapsedMs } = useSyncExternalStore(meter.subscribe, meter.read);
  const text = formatDuration(active ? elapsedMs : 0);
  return (
    <View accessible accessibilityLabel={strings.elapsed(text)} style={styles.row}>
      <View style={styles.line} />
      <View style={styles.bracket} />
      <Digits text={text} active={active} />
      <View style={styles.bracket} />
      <View style={styles.line} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  line: { flex: 1, height: 1, backgroundColor: colors.redDeep },
  bracket: { width: 2, height: 30, backgroundColor: colors.red, marginHorizontal: 10 },
});
