import { getIpAddressAsync } from "expo-network";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { Strings } from "../i18n/strings.ts";
import { CutPanel } from "../ui/CutPanel.tsx";
import { Icon } from "../ui/Icon.tsx";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { SectionTitle } from "../ui/SectionTitle.tsx";
import { TacticalButton } from "../ui/TacticalButton.tsx";
import { colors, fonts } from "../ui/theme.ts";
import { findFirst, neighborsOf, normalizeAddress } from "./address.ts";
import { PcError, checkSession, isMeetingNotesPc, pairWithPc } from "./pcClient.ts";
import type { Transcriber, TranscriberSnapshot } from "./transcriber.ts";

type Notice = { text: string; isError: boolean };
type Task = "find" | "pair" | "check" | null;

export function PcScreen({ strings, transcriber, snapshot }: {
  strings: Strings;
  transcriber: Transcriber;
  snapshot: TranscriberSnapshot;
}) {
  const { connection } = snapshot;
  const text = strings.pc;
  const [address, setAddress] = useState(connection?.address ?? "");
  const [code, setCode] = useState("");
  const [task, setTask] = useState<Task>(null);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);

  const explain = (error: unknown): string => {
    const kind = error instanceof PcError ? error.kind : null;
    if (kind === "wrongCode") return text.wrongCode;
    if (kind === "locked") return text.locked;
    if (kind === "unauthorized") return strings.transcript.unauthorized;
    if (kind === "offline") return text.unreachable;
    return String(error);
  };

  const perform = async (next: Task, action: () => Promise<Notice | null>) => {
    if (task !== null) return;
    setTask(next);
    setNotice(null);
    try {
      setNotice(await action());
    } catch (error) {
      setNotice({ text: explain(error), isError: true });
    } finally {
      setTask(null);
    }
  };

  const find = () =>
    perform("find", async () => {
      setProgress(0);
      const own = await getIpAddressAsync();
      const found = await findFirst(neighborsOf(own), isMeetingNotesPc, setProgress);
      if (found === null) return { text: text.notFound, isError: true };
      setAddress(found);
      if (connection) transcriber.connect({ ...connection, address: found });
      return { text: text.found(found), isError: false };
    });

  const pair = () =>
    perform("pair", async () => {
      const target = normalizeAddress(address);
      if (target === null) return { text: text.badAddress, isError: true };
      transcriber.connect(await pairWithPc(target, code.replace(/\D/g, "")));
      setCode("");
      return { text: text.connected, isError: false };
    });

  const check = () =>
    perform("check", async () => {
      if (connection) await checkSession(connection);
      transcriber.wake();
      return { text: text.connected, isError: false };
    });

  const confirmUnpair = () =>
    Alert.alert(text.unpairQuestion, text.unpairMessage, [
      { text: strings.main.cancel, style: "cancel" },
      {
        text: text.unpair,
        style: "destructive",
        onPress: () => {
          transcriber.disconnect();
          setNotice(null);
        },
      },
    ]);

  const isBusy = task !== null;
  const findLabel = task === "find" ? text.finding(Math.round(progress * 100)) : text.find;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <SectionTitle title={text.title} />
      {notice && (
        <CutPanel tone={notice.isError ? "alert" : "neutral"}>
          <Text accessibilityLiveRegion="polite" style={notice.isError ? styles.error : styles.value}>{notice.text}</Text>
        </CutPanel>
      )}
      {connection ? (
        <CutPanel style={styles.stack}>
          <View style={styles.row}>
            <Icon name="pc" size={30} color={colors.red} />
            <View>
              <Text style={styles.heading}>{text.paired}</Text>
              <Text style={styles.value}>{connection.address}</Text>
            </View>
          </View>
          <Text style={styles.muted}>{text.autoSend}</Text>
          <OutlineButton label={task === "check" ? text.checking : text.check} icon="check" disabled={isBusy} onPress={check} />
          <OutlineButton label={findLabel} icon="search" disabled={isBusy} onPress={find} />
          <OutlineButton label={text.unpair} icon="trash" disabled={isBusy} onPress={confirmUnpair} />
        </CutPanel>
      ) : (
        <CutPanel style={styles.stack}>
          <Text style={styles.muted}>{text.intro}</Text>
          <OutlineButton label={findLabel} icon="search" disabled={isBusy} onPress={find} />
          <Text style={styles.muted}>{text.address}</Text>
          <TextInput
            accessibilityLabel={text.address}
            style={styles.input}
            value={address}
            onChangeText={setAddress}
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
            placeholder="192.168.1.20"
            placeholderTextColor={colors.steelEdge}
          />
          <Text style={styles.muted}>{text.code}</Text>
          <TextInput
            accessibilityLabel={text.code}
            style={styles.input}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={9}
            placeholder="0000 0000"
            placeholderTextColor={colors.steelEdge}
          />
          <TacticalButton
            label={task === "pair" ? text.pairing : text.pair}
            icon="pc"
            disabled={isBusy || code.replace(/\D/g, "").length !== 8 || !address.trim()}
            onPress={() => void pair()}
          />
        </CutPanel>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 32, gap: 14 },
  stack: { gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  heading: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 20 },
  value: { color: colors.text },
  muted: { color: colors.muted },
  error: { color: colors.red },
  input: { color: colors.text, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.steelEdge, borderRadius: 4, paddingHorizontal: 12, minHeight: 50, fontFamily: fonts.mono, fontSize: 20 },
});
