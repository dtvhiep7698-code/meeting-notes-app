import { useRef, useState } from "react";
import { type GestureResponderEvent, StyleSheet, Text, View } from "react-native";
import { formatDuration } from "./format.ts";
import type { Strings } from "./i18n/strings.ts";
import { positionAt } from "./playback.ts";
import { colors, fonts } from "./ui/theme.ts";

const accessibilityStepMs = 10_000;

export function SeekBar({ positionMs, durationMs, strings, onSeek }: {
  positionMs: number;
  durationMs: number;
  strings: Strings["seek"];
  onSeek: (positionMs: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const [dragMs, setDragMs] = useState<number | null>(null);
  const trackLeftRef = useRef(0);

  const targetOf = (event: GestureResponderEvent) =>
    positionAt(event.nativeEvent.pageX - trackLeftRef.current, width, durationMs);
  const shownMs = Math.min(dragMs ?? positionMs, durationMs);
  const ratio = durationMs > 0 ? shownMs / durationMs : 0;

  return (
    <View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={strings.label}
        accessibilityValue={{ text: strings.value(formatDuration(shownMs), formatDuration(durationMs)) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => {
          const step = event.nativeEvent.actionName === "increment" ? accessibilityStepMs : -accessibilityStepMs;
          onSeek(Math.min(durationMs, Math.max(0, positionMs + step)));
        }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(event) => {
          trackLeftRef.current = event.nativeEvent.pageX - event.nativeEvent.locationX;
          setDragMs(targetOf(event));
        }}
        onResponderMove={(event) => setDragMs(targetOf(event))}
        onResponderRelease={(event) => {
          onSeek(targetOf(event));
          setDragMs(null);
        }}
        onResponderTerminate={() => setDragMs(null)}
        style={styles.touchArea}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: ratio * width }]} />
        </View>
        <View pointerEvents="none" style={[styles.thumb, { left: ratio * Math.max(0, width - thumbSize) }]} />
      </View>
      <View style={styles.times}>
        <Text style={styles.time}>{formatDuration(shownMs)}</Text>
        <Text style={styles.time}>{formatDuration(durationMs)}</Text>
      </View>
    </View>
  );
}

const thumbSize = 22;

const styles = StyleSheet.create({
  touchArea: { height: 48, justifyContent: "center" },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: "hidden" },
  fill: { height: 6, backgroundColor: colors.red },
  thumb: { position: "absolute", width: thumbSize, height: thumbSize, borderRadius: 4, backgroundColor: colors.red, borderWidth: 2, borderColor: colors.text },
  time: { color: colors.muted, fontFamily: fonts.mono },
  times: { flexDirection: "row", justifyContent: "space-between" },
});
