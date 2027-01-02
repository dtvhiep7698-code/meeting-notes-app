import { setStringAsync } from "expo-clipboard";
import { shareAsync } from "expo-sharing";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, ToastAndroid, View } from "react-native";
import { pcFeature } from "../edition.ts";
import { formatDuration } from "../format.ts";
import { type Strings, dictionaries } from "../i18n/strings.ts";
import { type Titles, documentTitle, shareName } from "../titles.ts";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { IconButton } from "../ui/TacticalButton.tsx";
import { colors, fonts } from "../ui/theme.ts";
import { type ActionItem, formatDue, notesText, withSpeakerNames } from "./notes.ts";
import type { NotesWriter } from "./notesWriter.ts";
import type { NotesEngine } from "./pcClient.ts";
import { writeShareFile } from "./store.ts";
import type { Transcript } from "./transcript.ts";

type Labels = Strings["notes"];

function TextList({ title, lines, empty }: { title: string; lines: string[]; empty: string }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
      {lines.length === 0 && <Text style={styles.muted}>{empty}</Text>}
      {lines.map((line, index) => (
        <View key={index} style={styles.bullet}>
          <Text style={styles.mark}>▪</Text>
          <Text selectable style={[styles.words, styles.fill]}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

function Action({ item, labels, listenFrom, canPlay, onPlay }: {
  item: ActionItem;
  labels: Labels;
  listenFrom: (time: string) => string;
  canPlay: boolean;
  onPlay: (startMs: number) => void;
}) {
  const due = formatDue(item);
  return (
    <View style={styles.action}>
      <Text selectable style={styles.words}>{item.text}</Text>
      <Text style={styles.muted}>{labels.owner}: <Text style={item.owner ? styles.known : styles.muted}>{item.owner ?? labels.notStated}</Text></Text>
      <Text style={styles.muted}>{labels.due}: <Text style={due ? styles.known : styles.muted}>{due ?? labels.notStated}</Text></Text>
      <View style={styles.sources}>
        {item.sourceMs.map((startMs) => (
          <Pressable key={startMs} accessibilityRole="button" accessibilityLabel={listenFrom(formatDuration(startMs))} disabled={!canPlay} onPress={() => onPlay(startMs)} style={styles.source}>
            <Text style={styles.time}>{formatDuration(startMs)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function NotesPanel({ name, titles, transcript, writer, strings, canPlay, onPlay }: {
  name: string;
  titles: Titles;
  transcript: Transcript;
  writer: NotesWriter;
  strings: Strings;
  canPlay: boolean;
  onPlay: (startMs: number) => void;
}) {
  const labels = strings.notes;
  const stage = useSyncExternalStore(writer.subscribe, writer.read)[name];
  const saved = useMemo(() => writer.load(name), [writer, name, stage]);
  const notes = saved && withSpeakerNames(saved, transcript.speakerNames);

  const [found, setFound] = useState<{ engine: NotesEngine } | { reason: string } | null>(null);
  const engine = found && "engine" in found ? found.engine : null;
  const explain = (reason: string) => labels.failures[reason as keyof Labels["failures"]] ?? labels.failures.FAILED;
  const isWorking = stage !== undefined && stage.kind !== "failed";
  const isChoosing = !notes && !isWorking;

  const findEngine = useCallback(async () => {
    setFound(null);
    setFound(await writer.readEngine());
  }, [writer]);
  useEffect(() => {
    if (isChoosing) void findEngine();
  }, [isChoosing, findEngine]);

  const confirmAgain = async () => {
    const latest = await writer.readEngine();
    if ("reason" in latest) return Alert.alert(labels.title, explain(latest.reason));
    Alert.alert(labels.againQuestion, labels.engines[latest.engine].againMessage, [
      { text: strings.main.cancel, style: "cancel" },
      { text: labels.again, onPress: () => writer.start(name, latest.engine) },
    ]);
  };
  const exportText = () => (notes ? notesText(documentTitle(titles, name), notes, dictionaries.en.notes) : "");
  const copy = async () => {
    try {
      await setStringAsync(exportText(), { android: { isSensitive: true } });
      ToastAndroid.show(labels.copied, ToastAndroid.SHORT);
    } catch (error) {
      Alert.alert(strings.transcript.copyFailed, String(error));
    }
  };
  const share = async () => {
    try {
      await shareAsync(writeShareFile(`${shareName(titles, name)}-notes`, exportText()), { mimeType: "text/plain" });
    } catch (error) {
      Alert.alert(strings.main.shareFailed, String(error));
    }
  };

  if (transcript.segments.length === 0) return <Text style={[styles.muted, styles.content]}>{strings.transcript.empty}</Text>;

  const failure = stage?.kind === "failed" ? explain(stage.reason) : null;
  const progress = stage?.kind === "writing" && stage.progress > 0 ? ` ${Math.round(stage.progress * 100)}%` : "";

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
      {failure && <Text accessibilityLiveRegion="polite" style={styles.error}>{failure}</Text>}
      {isWorking && (
        <View style={styles.working}>
          <ActivityIndicator color={colors.red} />
          <Text accessibilityLiveRegion="polite" style={[styles.words, styles.fill]}>{stage.kind === "offline" ? strings.transcript.offline : `${pcFeature ? labels.writing : labels.writingOnPhone}${progress}`}</Text>
          <IconButton label={strings.main.cancel} icon="close" onPress={() => writer.cancel(name)} />
        </View>
      )}
      {isChoosing && !found && <ActivityIndicator color={colors.red} />}
      {isChoosing && found && "reason" in found && (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.words}>{explain(found.reason)}</Text>
          <OutlineButton label={labels.retry} icon="redo" onPress={() => void findEngine()} />
        </>
      )}
      {isChoosing && engine && (
        <>
          <Text style={styles.words}>{labels.engines[engine].intro}</Text>
          <Text style={styles.muted}>{labels.engines[engine].privacy}</Text>
          <Text style={styles.muted}>{labels.engines[engine].cost}</Text>
          <OutlineButton label={failure ? labels.retry : labels.create} icon="text" onPress={() => writer.start(name, engine)} />
        </>
      )}
      {notes && (
        <>
          <View style={styles.tools}>
            <Text style={[styles.muted, styles.fill]}>{labels.warning}</Text>
            <IconButton label={labels.again} icon="redo" disabled={isWorking} onPress={() => void confirmAgain()} />
            <IconButton label={strings.transcript.copy} icon="copy" onPress={() => void copy()} />
            <IconButton label={strings.transcript.share} icon="share" onPress={() => void share()} />
          </View>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.heading}>{labels.summary}</Text>
            <Text selectable style={styles.words}>{notes.summary}</Text>
          </View>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.heading}>{labels.actionItems}</Text>
            {notes.actionItems.length === 0 && <Text style={styles.muted}>{labels.none}</Text>}
            {notes.actionItems.map((item, index) => (
              <Action key={index} item={item} labels={labels} listenFrom={strings.transcript.listenFrom} canPlay={canPlay} onPlay={onPlay} />
            ))}
          </View>
          <TextList title={labels.decisions} lines={notes.decisions} empty={labels.none} />
          <TextList title={labels.keyPoints} lines={notes.keyPoints} empty={labels.none} />
          {pcFeature && <TextList title={labels.openQuestions} lines={notes.openQuestions} empty={labels.none} />}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 22, paddingVertical: 14, gap: 16 },
  tools: { flexDirection: "row", alignItems: "center" },
  working: { flexDirection: "row", alignItems: "center", gap: 12 },
  section: { gap: 8 },
  heading: { color: colors.red, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 17 },
  bullet: { flexDirection: "row", gap: 10 },
  mark: { color: colors.red, lineHeight: 23 },
  words: { color: colors.text, fontSize: 16, lineHeight: 23 },
  action: { borderLeftWidth: 3, borderLeftColor: colors.red, paddingLeft: 12, gap: 2 },
  known: { color: colors.text },
  sources: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  source: { minHeight: 40, justifyContent: "center" },
  time: { color: colors.muted, fontFamily: fonts.mono, textDecorationLine: "underline" },
  muted: { color: colors.muted, lineHeight: 20 },
  error: { color: colors.red },
});
