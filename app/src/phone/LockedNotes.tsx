import { StyleSheet, Text, View } from "react-native";
import type { Strings } from "../i18n/strings.ts";
import { CutPanel } from "../ui/CutPanel.tsx";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { colors } from "../ui/theme.ts";

export function LockedNotes({ strings, onSeePlans }: { strings: Strings["plans"]; onSeePlans: () => void }) {
  return (
    <View style={styles.content}>
      <CutPanel style={styles.stack}>
        <Text style={styles.text}>{strings.lockedNotes}</Text>
        <OutlineButton label={strings.see} icon="lock" onPress={onSeePlans} />
      </CutPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 22, paddingTop: 14 },
  stack: { gap: 14 },
  text: { color: colors.text, fontSize: 16, lineHeight: 23 },
});
