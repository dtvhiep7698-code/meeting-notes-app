import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { appTitle } from "../edition.ts";
import { useStrings } from "../i18n/useStrings.ts";
import { Logo } from "./Logo.tsx";
import { colors, fonts } from "./theme.ts";

const blocks = 12;
const litBlocks = 4;
const stepMs = 90;

export function LoadingScreen({ errorMessage }: { errorMessage: string | null }) {
  const { loading: strings } = useStrings();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (errorMessage !== null) return;
    const timer = setInterval(() => setStep((current) => (current + 1) % blocks), stepMs);
    return () => clearInterval(timer);
  }, [errorMessage]);

  return (
    <View style={styles.screen}>
      <Logo width={170} />
      <View style={styles.footer}>
        <Text style={styles.title}>{appTitle}</Text>
        {errorMessage === null ? (
          <>
            <View style={styles.bar}>
              {Array.from({ length: blocks }, (_, index) => (
                <View key={index} style={[styles.block, (index - step + blocks) % blocks < litBlocks && styles.blockLit]} />
              ))}
            </View>
            <Text style={styles.text}>{strings.starting}</Text>
          </>
        ) : (
          <Text style={styles.text}>{strings.failed(errorMessage)}</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" },
  footer: { position: "absolute", top: "66%", left: 24, right: 24, alignItems: "center", gap: 14 },
  title: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 28, letterSpacing: 2 },
  bar: { flexDirection: "row", gap: 4 },
  block: { width: 12, height: 8, backgroundColor: colors.redDim, opacity: 0.45 },
  blockLit: { backgroundColor: colors.red, opacity: 1 },
  text: { color: colors.muted, textAlign: "center" },
});
