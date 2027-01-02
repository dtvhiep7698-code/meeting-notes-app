import { useState } from "react";
import { Linking, StyleSheet, Text } from "react-native";
import type { Strings } from "../i18n/strings.ts";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { SectionTitle } from "../ui/SectionTitle.tsx";
import { colors } from "../ui/theme.ts";
import { isKofiPage, supportLink } from "./supportLink.ts";

export function SupportPanel({ strings }: { strings: Strings }) {
  const [hasFailed, setHasFailed] = useState(false);
  const text = strings.support;
  if (!isKofiPage(supportLink)) return null;
  const open = () => {
    setHasFailed(false);
    Linking.openURL(supportLink).catch(() => setHasFailed(true));
  };
  return (
    <>
      <SectionTitle title={text.title} />
      <Text style={styles.text}>{text.intro}</Text>
      <OutlineButton label={text.open} icon="heart" onPress={open} />
      {hasFailed && <Text accessibilityLiveRegion="polite" style={styles.error}>{text.failed(supportLink)}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.text, lineHeight: 20 },
  error: { color: colors.red, lineHeight: 20 },
});
