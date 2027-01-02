import { useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import type { Strings } from "../i18n/strings.ts";
import { CutPanel } from "../ui/CutPanel.tsx";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { colors } from "../ui/theme.ts";
import { summaryModel } from "./model.ts";
import { modelStore } from "./modelStore.ts";
import { formatGigabytes } from "./specs.ts";

export function ModelPanel({ strings }: { strings: Strings }) {
  const text = strings.model;
  const state = useSyncExternalStore(modelStore.subscribe, modelStore.read);
  const size = formatGigabytes(summaryModel.bytes);

  const confirmRemove = () =>
    Alert.alert(text.removeQuestion, text.removeMessage(size), [
      { text: strings.main.cancel, style: "cancel" },
      { text: strings.main.delete, style: "destructive", onPress: modelStore.remove },
    ]);

  return (
    <CutPanel style={styles.stack}>
      {state.kind === "absent" && (
        <>
          <Text style={styles.text}>{text.intro(size)}</Text>
          {state.failure && <Text accessibilityLiveRegion="polite" style={styles.error}>{text.failures[state.failure]}</Text>}
          {state.shortfalls.length > 0 && <Text style={styles.error}>{text.notEnough}</Text>}
          {state.shortfalls.map(({ kind, needed, found }) => (
            <Text key={kind} style={styles.text}>▪ {text.shortfalls[kind](needed, found ?? text.unreadable)}</Text>
          ))}
          {state.shortfalls.length > 0 ? (
            <Text style={styles.muted}>{text.stillWorks}</Text>
          ) : (
            <OutlineButton label={text.download(size)} icon="text" onPress={() => modelStore.download(text.notification)} />
          )}
        </>
      )}
      {state.kind === "downloading" && (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.text}>{state.isWaiting ? text.waiting : text.downloading(Math.floor(state.ratio * 100))}</Text>
          <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(100, state.ratio * 100)}%` }]} /></View>
          <Text style={styles.muted}>{text.leave}</Text>
          <OutlineButton label={strings.main.cancel} icon="close" onPress={modelStore.cancel} />
        </>
      )}
      {state.kind === "checking" && (
        <View style={styles.row}>
          <ActivityIndicator color={colors.red} />
          <Text style={styles.text}>{text.checking}</Text>
        </View>
      )}
      {state.kind === "ready" && (
        <>
          <Text style={styles.text}>{text.ready(size)}</Text>
          <OutlineButton label={text.remove} icon="trash" onPress={confirmRemove} />
        </>
      )}
    </CutPanel>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flexShrink: 1, color: colors.text, fontSize: 16, lineHeight: 23 },
  muted: { color: colors.muted, lineHeight: 20 },
  error: { color: colors.red, lineHeight: 20 },
  track: { height: 8, backgroundColor: colors.steel },
  fill: { height: 8, backgroundColor: colors.red },
});
