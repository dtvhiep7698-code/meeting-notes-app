import { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Strings } from "../i18n/strings.ts";
import { SupportPanel } from "../support/SupportPanel.tsx";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { SectionTitle } from "../ui/SectionTitle.tsx";
import { colors, fonts } from "../ui/theme.ts";
import { ModelPanel } from "./ModelPanel.tsx";
import { lfmLicense } from "./lfmLicense.ts";

export function AiScreen({ strings }: { strings: Strings }) {
  const [isReading, setIsReading] = useState(false);
  const text = strings.model;
  const close = () => setIsReading(false);
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <SectionTitle title={text.title} />
      <ModelPanel strings={strings} />
      <SupportPanel strings={strings} />
      <Text style={styles.muted}>{text.credits}</Text>
      <Text style={styles.muted}>{strings.waiting.credits}</Text>
      <OutlineButton label={text.license} icon="info" onPress={() => setIsReading(true)} />
      <Modal visible={isReading} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={styles.page}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.licence}>{lfmLicense}</Text>
          </ScrollView>
          <View style={styles.bottom}><OutlineButton label={text.close} icon="close" onPress={close} /></View>
        </SafeAreaView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 32, gap: 14 },
  muted: { color: colors.muted, lineHeight: 20 },
  page: { flex: 1, backgroundColor: colors.background },
  licence: { color: colors.text, fontFamily: fonts.mono, fontSize: 12, lineHeight: 17 },
  bottom: { paddingHorizontal: 22, paddingVertical: 10 },
});
