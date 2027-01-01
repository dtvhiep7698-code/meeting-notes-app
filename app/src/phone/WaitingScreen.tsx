import { type ReactNode, useEffect } from "react";
import { BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";
import { pcFeature } from "../edition.ts";
import type { Strings } from "../i18n/strings.ts";
import { TranscriptProgress } from "../transcript/TranscriptBar.tsx";
import type { JobStage } from "../transcript/runJob.ts";
import { CutPanel } from "../ui/CutPanel.tsx";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { IconButton } from "../ui/TacticalButton.tsx";
import { colors, fonts } from "../ui/theme.ts";

export function WaitingScreen({ title, stage, strings, footer, onRetry, onCancel, onOpen, onClose }: {
  title: string;
  stage: JobStage | null;
  strings: Strings;
  footer: ReactNode;
  onRetry: () => void;
  onCancel: () => void;
  onOpen: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <IconButton label={strings.transcript.back} icon="back" active onPress={onClose} />
        <Text numberOfLines={2} style={styles.title}>{title}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <CutPanel style={styles.stack}>
          {stage ? (
            <>
              <TranscriptProgress stage={stage} strings={strings.transcript} onPress={onRetry} onCancel={onCancel} />
              {stage.kind !== "failed" && <Text style={styles.muted}>{strings.waiting.leave}</Text>}
              <Text style={styles.muted}>{pcFeature ? strings.waiting.qualityBilingual : strings.waiting.quality}</Text>
            </>
          ) : (
            <OutlineButton label={strings.transcript.open} icon="text" onPress={onOpen} />
          )}
        </CutPanel>
        {footer}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.redDeep },
  title: { flex: 1, color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 18 },
  content: { paddingHorizontal: 22, paddingVertical: 18, gap: 40 },
  stack: { gap: 10, minHeight: 250 },
  muted: { color: colors.muted, lineHeight: 20 },
});
