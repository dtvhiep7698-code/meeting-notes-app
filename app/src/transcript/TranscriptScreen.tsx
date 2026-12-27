import { setStringAsync } from "expo-clipboard";
import { shareAsync } from "expo-sharing";
import { type ReactNode, useEffect, useState } from "react";
import { Alert, BackHandler, FlatList, Modal, Pressable, StyleSheet, Text, ToastAndroid, View } from "react-native";
import { SeekBar } from "../SeekBar.tsx";
import { formatDuration, formatRecordingTitle } from "../format.ts";
import type { Strings } from "../i18n/strings.ts";
import { type Titles, documentTitle, shareName, titleOf } from "../titles.ts";
import { CutPanel } from "../ui/CutPanel.tsx";
import { NameDialog } from "../ui/NameDialog.tsx";
import { OutlineButton } from "../ui/OutlineButton.tsx";
import { IconButton } from "../ui/TacticalButton.tsx";
import { colors, fonts } from "../ui/theme.ts";
import type { useRecordingPlayer } from "../useRecordingPlayer.ts";
import { saveTranscript, writeShareFile } from "./store.ts";
import { type Transcript, countSpeakers, renameSpeaker, speakerLabel, transcriptText } from "./transcript.ts";

type Tab = "transcript" | "notes";
type Playback = ReturnType<typeof useRecordingPlayer>["view"];

const speakerColors = ["#ff6b61", "#5ac8fa", "#ffd60a", "#30d158", "#bf8cff", "#ff9f0a"];

const speakerChoices = [null, 2, 3, 4, 5, 6];

function RedoDialog({ strings, onRedo, onClose }: {
  strings: Strings;
  onRedo: (speakerCount: number | null) => void;
  onClose: () => void;
}) {
  const [count, setCount] = useState<number | null>(null);
  const text = strings.transcript;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{text.againQuestion}</Text>
          <Text style={styles.muted}>{text.againMessage}</Text>
          <Text style={styles.words}>{text.howManySpeakers}</Text>
          <View style={styles.choices}>
            {speakerChoices.map((choice) => (
              <Pressable
                key={choice ?? 0}
                accessibilityRole="radio"
                accessibilityState={{ checked: choice === count }}
                onPress={() => setCount(choice)}
                style={[styles.choice, choice === count && styles.chosen]}
              >
                <Text style={styles.speakerChoice}>{choice ?? text.automatic}</Text>
              </Pressable>
            ))}
          </View>
          <OutlineButton label={text.again} icon="redo" onPress={() => onRedo(count)} />
          <OutlineButton label={strings.main.cancel} icon="close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

export function TranscriptScreen({ name, titles, initialTranscript, strings, playback, canPlay, renderNotes, onPlay, onStop, onRedo, onClose }: {
  name: string;
  titles: Titles;
  initialTranscript: Transcript;
  strings: Strings;
  playback: Playback;
  canPlay: boolean;
  renderNotes: ((transcript: Transcript) => ReactNode) | null;
  onPlay: (startMs: number) => void;
  onStop: () => void;
  onRedo: (speakerCount: number | null) => void;
  onClose: () => void;
}) {
  const [transcript, setTranscript] = useState(initialTranscript);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [view, setView] = useState<Tab>("transcript");
  const [isRedoing, setIsRedoing] = useState(false);
  const text = strings.transcript;
  const isPlaying = playback?.phase === "loading" || playback?.phase === "playing";

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const saveName = (speaker: number, newName: string) => {
    const next = renameSpeaker(transcript, speaker, newName);
    try {
      saveTranscript(name, next);
      setTranscript(next);
      setRenaming(null);
    } catch (error) {
      Alert.alert(text.openFailed, String(error));
    }
  };

  const share = async () => {
    try {
      const uri = writeShareFile(shareName(titles, name), transcriptText(documentTitle(titles, name), transcript, text));
      await shareAsync(uri, { mimeType: "text/plain" });
    } catch (error) {
      Alert.alert(strings.main.shareFailed, String(error));
    }
  };

  const copy = async () => {
    try {
      await setStringAsync(transcriptText(documentTitle(titles, name), transcript, text), { android: { isSensitive: true } });
      ToastAndroid.show(text.copied, ToastAndroid.SHORT);
    } catch (error) {
      Alert.alert(text.copyFailed, String(error));
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.top}>
        <IconButton label={text.back} icon="back" active onPress={onClose} />
        <View style={styles.heading}>
          <Text numberOfLines={2} style={styles.title}>{titleOf(titles, name)}</Text>
          {titles[name] && <Text style={styles.muted}>{formatRecordingTitle(name)}</Text>}
          <Text style={styles.muted}>
            {formatDuration(transcript.durationMs)} · {text.speakerCount(countSpeakers(transcript))}
          </Text>
        </View>
        {view === "transcript" && (
          <>
            <IconButton label={text.again} icon="redo" onPress={() => setIsRedoing(true)} />
            <IconButton label={text.copy} icon="copy" onPress={() => void copy()} />
            <IconButton label={text.share} icon="share" onPress={() => void share()} />
          </>
        )}
      </View>
      {renderNotes && (
        <View style={styles.views}>
          {(["transcript", "notes"] as const).map((key) => (
            <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: view === key }} onPress={() => setView(key)} style={[styles.view, view === key && styles.viewActive]}>
              <Text style={[styles.viewLabel, view === key && styles.viewLabelActive]}>{strings[key].title}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {renderNotes && view === "notes" ? renderNotes(transcript) : (
        <FlatList
          data={transcript.segments}
          keyExtractor={(_, index) => String(index)}
          contentContainerStyle={styles.content}
          ListEmptyComponent={<Text style={styles.muted}>{text.empty}</Text>}
          renderItem={({ item }) => {
            const { speaker, startMs, endMs } = item;
            const isCurrent = isPlaying && playback.positionMs >= startMs && playback.positionMs < endMs;
            const color = speaker === null ? colors.muted : speakerColors[(speaker - 1) % speakerColors.length];
            return (
              <View style={[styles.segment, { borderLeftColor: color }, isCurrent && styles.current]}>
                <View style={styles.line}>
                  <Pressable accessibilityRole="button" disabled={speaker === null} onPress={() => setRenaming(speaker)} style={styles.touch}>
                    <Text style={[styles.speaker, { color }]}>{speakerLabel(transcript, speaker, text)}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={text.listenFrom(formatDuration(startMs))} disabled={!canPlay} onPress={() => onPlay(startMs)} style={styles.touch}>
                    <Text style={styles.time}>{formatDuration(startMs)}</Text>
                  </Pressable>
                </View>
                <Text selectable style={styles.words}>{item.text}</Text>
              </View>
            );
          }}
        />
      )}
      {playback && (
        <CutPanel style={styles.player}>
          <View style={styles.seek}>
            {playback.phase === "failed" ? (
              <Text style={styles.error}>{strings.card.playFailed(playback.message ?? "")}</Text>
            ) : (
              playback.durationMs !== null && <SeekBar positionMs={playback.positionMs} durationMs={playback.durationMs} strings={strings.seek} onSeek={onPlay} />
            )}
          </View>
          <IconButton label={isPlaying ? strings.card.stop : strings.card.play} icon={isPlaying ? "stop" : "play"} active disabled={!canPlay} onPress={() => (isPlaying ? onStop() : onPlay(0))} />
        </CutPanel>
      )}
      {isRedoing && <RedoDialog strings={strings} onRedo={onRedo} onClose={() => setIsRedoing(false)} />}
      {renaming !== null && (
        <NameDialog
          title={text.renameTitle}
          hint={text.renameHint}
          initialName={transcript.speakerNames[renaming] ?? ""}
          placeholder={text.speaker(renaming)}
          maxLength={40}
          saveLabel={text.save}
          cancelLabel={strings.main.cancel}
          onSave={(newName) => saveName(renaming, newName)}
          onClose={() => setRenaming(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.redDeep },
  views: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.line },
  view: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  viewActive: { borderBottomColor: colors.red, backgroundColor: colors.redFaint },
  viewLabel: { color: colors.muted, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 15 },
  viewLabelActive: { color: colors.text },
  heading: { flex: 1, paddingHorizontal: 6 },
  title: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 18 },
  content: { paddingHorizontal: 22, paddingVertical: 14, gap: 12 },
  segment: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 4 },
  current: { backgroundColor: colors.redFaint },
  line: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  touch: { minHeight: 40, justifyContent: "center", flexShrink: 1 },
  speaker: { fontFamily: fonts.condensed, fontWeight: "700", fontSize: 16 },
  time: { color: colors.muted, fontFamily: fonts.mono, textDecorationLine: "underline" },
  words: { color: colors.text, fontSize: 16, lineHeight: 23 },
  player: { marginHorizontal: 22, marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
  seek: { flex: 1 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { minWidth: 48, minHeight: 48, paddingHorizontal: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.steelEdge, borderRadius: 4 },
  chosen: { borderColor: colors.red, backgroundColor: colors.redPanel },
  speakerChoice: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 16 },
  muted: { color: colors.muted },
  error: { color: colors.red },
  backdrop: { flex: 1, backgroundColor: "#000000c0", justifyContent: "flex-start", paddingTop: 120, paddingHorizontal: 26 },
  dialog: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.redDeep, borderRadius: 6, padding: 18, gap: 12 },
});
