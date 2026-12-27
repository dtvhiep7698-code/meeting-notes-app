import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Strings } from "../i18n/strings.ts";
import { Icon } from "../ui/Icon.tsx";
import { IconButton } from "../ui/TacticalButton.tsx";
import { colors, fonts } from "../ui/theme.ts";
import type { JobStage } from "./runJob.ts";

export type TranscriptState = { kind: "locked" } | { kind: "none" } | { kind: "done" } | { kind: "active"; stage: JobStage };

function stageText(stage: JobStage, strings: Strings["transcript"]): string {
  if (stage.kind === "sending") return strings.sending(Math.round(stage.progress * 100));
  if (stage.kind === "transcribing") return strings.transcribing(Math.round(stage.progress * 100));
  return strings[stage.kind];
}

export function TranscriptButton({ state, strings, disabled, onPress }: {
  state: TranscriptState;
  strings: Strings["transcript"];
  disabled: boolean;
  onPress: () => void;
}) {
  if (state.kind === "locked") return <IconButton label={strings.locked} icon="lock" onPress={onPress} />;
  if (state.kind === "done") return <IconButton label={strings.open} icon="text" active disabled={disabled} onPress={onPress} />;
  return <IconButton label={strings.create} icon="textAdd" disabled={disabled || state.kind === "active"} onPress={onPress} />;
}

export function TranscriptProgress({ stage, strings, onPress, onCancel }: {
  stage: JobStage;
  strings: Strings["transcript"];
  onPress: () => void;
  onCancel: () => void;
}) {
  const isProblem = stage.kind === "failed" || stage.kind === "offline" || stage.kind === "unauthorized";
  const progress = "progress" in stage ? stage.progress : 0;
  return (
    <View style={styles.bar}>
      <View pointerEvents="none" style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
      <Pressable accessibilityRole="button" disabled={stage.kind !== "failed" && stage.kind !== "unauthorized"} onPress={onPress} style={styles.text}>
        <Text accessibilityLiveRegion="polite" style={[styles.label, isProblem && styles.problem]}>{stageText(stage, strings)}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={strings.cancel} onPress={onCancel} style={styles.cancel}>
        <Icon name="close" size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: 48, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.redDeep, borderRadius: 4, backgroundColor: colors.background, overflow: "hidden" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: colors.redPanel },
  text: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, minHeight: 48, justifyContent: "center" },
  label: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 15 },
  problem: { color: colors.red },
  cancel: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
});
