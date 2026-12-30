import { shareAsync } from "expo-sharing";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Alert, AppState, BackHandler, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StartupGate } from "./src/StartupGate.tsx";
import { pcFeature, publicFeature } from "./src/edition.ts";
import { formatMegabytes, formatRecordingTitle } from "./src/format.ts";
import { useStrings } from "./src/i18n/useStrings.ts";
import { WaitingScreen } from "./src/phone/WaitingScreen.tsx";
import { setNotificationTitle } from "./src/phone/phoneTranscriber.ts";
import {
  type RecordingItem,
  type RecordingReport,
  deleteRecording,
  diskSpace,
  inspectRecording,
  listRecordings,
} from "./src/recordings.ts";
import { TranscriptButton, TranscriptProgress, type TranscriptState } from "./src/transcript/TranscriptBar.tsx";
import { TranscriptScreen } from "./src/transcript/TranscriptScreen.tsx";
import { clearShareFiles, copyShareFile, loadTranscript } from "./src/transcript/store.ts";
import type { Transcript } from "./src/transcript/transcript.ts";
import { hoursLastMonth } from "./src/plans/plans.ts";
import { loadTitles, saveTitles } from "./src/titleStore.ts";
import { type Titles, maxTitleLength, renameRecordings, shareName, titleOf, withoutTitles } from "./src/titles.ts";
import { CutPanel } from "./src/ui/CutPanel.tsx";
import { Header } from "./src/ui/Header.tsx";
import { Icon, type IconName } from "./src/ui/Icon.tsx";
import { LevelGauge } from "./src/ui/LevelGauge.tsx";
import { LibraryBar } from "./src/ui/LibraryBar.tsx";
import { NameDialog } from "./src/ui/NameDialog.tsx";
import { RecordingCard } from "./src/ui/RecordingCard.tsx";
import { ScreenFrame } from "./src/ui/ScreenFrame.tsx";
import { SectionTitle } from "./src/ui/SectionTitle.tsx";
import { SegmentClock } from "./src/ui/SegmentClock.tsx";
import { TacticalButton } from "./src/ui/TacticalButton.tsx";
import { colors, fonts } from "./src/ui/theme.ts";
import { useMeetingRecorder } from "./src/useMeetingRecorder.ts";
import { useRecordingPlayer } from "./src/useRecordingPlayer.ts";

type Tab = "record" | "library" | "pc" | "plans";
type OpenTranscript = { item: RecordingItem; transcript: Transcript };

const storageBlocks = 36;
const tabs: { key: Tab; icon: IconName }[] = [
  { key: "record", icon: "mic" },
  { key: "library", icon: "folder" },
  pcFeature ? { key: "pc", icon: "pc" } : { key: "plans", icon: "plans" },
];
const transcriber = (pcFeature ?? publicFeature)!.transcriber;
const NotesPanel = pcFeature?.NotesPanel;
const notesWriter = pcFeature?.notes;
const LockedNotes = publicFeature?.LockedNotes;
const readPc = () => pcFeature?.link.read() ?? null;
const subscribePc = (listener: () => void) => pcFeature?.link.subscribe(listener) ?? (() => {});

function MainScreen() {
  const strings = useStrings();
  const text = strings.main;
  const jobs = useSyncExternalStore(transcriber.subscribe, transcriber.read);
  const pc = useSyncExternalStore(subscribePc, readPc);
  const [tab, setTab] = useState<Tab>("record");
  const [items, setItems] = useState<RecordingItem[]>([]);
  const [disk, setDisk] = useState({ free: 0, total: 0 });
  const [reports, setReports] = useState<Record<string, RecordingReport>>({});

  const [titles, setTitles] = useState<Titles>(loadTitles);
  const [selection, setSelection] = useState<ReadonlySet<string> | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [opened, setOpened] = useState<OpenTranscript | null>(null);
  const [waitingFor, setWaitingFor] = useState<RecordingItem | null>(null);

  const refresh = useCallback(() => {
    try {
      setItems(listRecordings());
      setDisk(diskSpace());
    } catch (error) {
      Alert.alert(text.listFailed, String(error));
    }
  }, [text]);
  const finishRecording = useCallback((name: string) => {
    refresh();
    if (pcFeature && AppState.currentState === "active") transcriber.enqueue(name);
  }, [refresh]);
  const recorder = useMeetingRecorder(finishRecording);
  const player = useRecordingPlayer();
  const busy = recorder.phase !== "idle";

  useEffect(refresh, [refresh]);

  useEffect(() => {
    try {
      clearShareFiles();
    } catch (error) {
      console.warn(error);
    }
  }, []);

  useEffect(() => {
    setNotificationTitle(strings.waiting.notification);
    const wake = () => {
      transcriber.wake();
      notesWriter?.wake();
    };
    wake();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") wake();
    });
    return () => subscription.remove();
  }, [strings]);

  const isSelecting = selection !== null;
  useEffect(() => {
    if (!isSelecting) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelection(null);
      return true;
    });
    return () => subscription.remove();
  }, [isSelecting]);

  const attempt = async (title: string, action: () => void | Promise<void>) => {
    try {
      await action();
    } catch (error) {
      Alert.alert(title, String(error));
    }
  };

  const openTab = (next: Tab) => {
    setSelection(null);
    setTab(next);
  };

  const startRecording = () => {
    setSelection(null);
    player.stop();
    void recorder.start();
  };

  const removeRecordings = (targets: RecordingItem[]) => {
    player.stop();
    const removed: string[] = [];
    try {
      for (const target of targets) {
        transcriber.forget(target.name);
        deleteRecording(target);
        removed.push(target.name);
      }
    } finally {
      const next = withoutTitles(titles, removed);
      setTitles(next);
      setSelection(null);
      refresh();
      saveTitles(next);
    }
  };

  const confirmDelete = (item: RecordingItem) =>
    Alert.alert(text.deleteQuestion, `${titles[item.name] ?? formatRecordingTitle(item.name)}${jobs.finished.has(item.name) ? `\n${text.deleteWithTranscript}` : ""}`, [
      { text: text.cancel, style: "cancel" },
      {
        text: text.delete,
        style: "destructive",
        onPress: () => attempt(text.deleteFailed, () => {
          removeRecordings([item]);
        }),
      },
    ]);

  const chosen = selection ? items.filter(({ name }) => selection.has(name)) : [];

  const toggle = (name: string) =>
    setSelection((current) => {
      const next = new Set(current);
      if (!next.delete(name)) next.add(name);
      return next;
    });

  const confirmDeleteChosen = () => {
    if (chosen.length === 1) {
      confirmDelete(chosen[0]);
      return;
    }
    const transcriptCount = chosen.filter(({ name }) => jobs.finished.has(name)).length;
    const message = [transcriptCount > 0 && strings.library.deleteWithTranscripts(transcriptCount), strings.library.deleteForever].filter(Boolean).join("\n");
    Alert.alert(strings.library.deleteQuestion(chosen.length), message, [
      { text: text.cancel, style: "cancel" },
      { text: text.delete, style: "destructive", onPress: () => attempt(text.deleteFailed, () => removeRecordings(chosen)) },
    ]);
  };

  const renameChosen = (title: string) =>
    attempt(strings.library.renameFailed, () => {
      const next = renameRecordings(titles, chosen.map(({ name }) => name), title);
      saveTitles(next);
      setTitles(next);
      setIsRenaming(false);
      setSelection(null);
    });

  const share = async (item: RecordingItem) => {
    const extension = item.name.slice(item.name.lastIndexOf("."));
    const uri = titles[item.name] ? await copyShareFile(item.uri, `${shareName(titles, item.name)}${extension}`) : item.uri;
    await shareAsync(uri, { mimeType: extension === ".aac" ? "audio/aac" : "audio/mp4" });
  };

  const transcriptStateOf = (name: string): TranscriptState => {
    const stage = jobs.stages[name];
    if (stage) return { kind: "active", stage };
    return { kind: jobs.finished.has(name) ? "done" : "none" };
  };

  const openTranscriptOf = (item: RecordingItem) => {
    const state = transcriptStateOf(item.name);
    if (state.kind === "done") {
      void attempt(strings.transcript.openFailed, () => {
        player.stop();
        setOpened({ item, transcript: loadTranscript(item.name) });
      });
    } else {
      transcriber.enqueue(item.name);
      setWaitingFor(item);
    }
  };

  const closeTranscript = useCallback(() => {
    player.stop();
    setOpened(null);
  }, [player.stop]);

  const closeWaiting = useCallback(() => setWaitingFor(null), []);

  const isRecording = recorder.phase === "recording";
  const usedRatio = disk.total > 0 ? 1 - disk.free / disk.total : 0;
  const usedBlocks = Math.round(usedRatio * storageBlocks);

  const alert = recorder.message && <CutPanel tone="alert"><Text style={styles.error}>{recorder.message}</Text></CutPanel>;

  const renderCard = (item: RecordingItem, onSelect?: () => void) => {
    const transcriptState = transcriptStateOf(item.name);
    return (
      <RecordingCard
        key={item.uri}
        item={item}
        title={titles[item.name]}
        isSelected={onSelect && selection ? selection.has(item.name) : null}
        onSelect={onSelect}
        playback={player.view?.uri === item.uri ? player.view : null}
        report={reports[item.uri]}
        disabled={busy}
        strings={strings}
        transcriptButton={<TranscriptButton state={transcriptState} strings={strings.transcript} disabled={busy} onPress={() => openTranscriptOf(item)} />}
        transcriptProgress={transcriptState.kind === "active" && (
          <TranscriptProgress
            stage={transcriptState.stage}
            strings={strings.transcript}
            onPress={() => openTranscriptOf(item)}
            onCancel={() => transcriber.cancel(item.name)}
          />
        )}
        onPlay={(startMs) => void player.play(item, startMs)}
        onStop={player.stop}
        onInspect={() => attempt(text.inspectFailed, () => {
          const { [item.uri]: shown, ...others } = reports;
          setReports(shown ? others : { ...others, [item.uri]: inspectRecording(item) });
        })}
        onShare={() => attempt(text.shareFailed, () => share(item))}
        onDelete={() => confirmDelete(item)}
      />
    );
  };

  if (opened) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <TranscriptScreen
            name={opened.item.name}
            titles={titles}
            initialTranscript={opened.transcript}
            strings={strings}
            playback={player.view?.uri === opened.item.uri ? player.view : null}
            canPlay={!busy}
            renderNotes={NotesPanel && notesWriter ? (transcript) => (
              <NotesPanel
                name={opened.item.name}
                titles={titles}
                transcript={transcript}
                writer={notesWriter}
                strings={strings}
                canPlay={!busy}
                onPlay={(startMs) => void player.play(opened.item, startMs)}
              />
            ) : LockedNotes ? () => (
              <LockedNotes
                strings={strings.plans}
                onSeePlans={() => {
                  closeTranscript();
                  openTab("plans");
                }}
              />
            ) : null}
            onPlay={(startMs) => void player.play(opened.item, startMs)}
            onStop={player.stop}
            onRedo={() => {
              closeTranscript();
              transcriber.enqueue(opened.item.name);
              setWaitingFor(opened.item);
            }}
            onClose={closeTranscript}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (waitingFor) {
    const state = transcriptStateOf(waitingFor.name);
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <WaitingScreen
            title={titleOf(titles, waitingFor.name)}
            stage={state.kind === "active" ? state.stage : null}
            strings={strings}
            footer={publicFeature && <publicFeature.WaitingAd label={strings.waiting.ad} />}
            onRetry={() => transcriber.enqueue(waitingFor.name)}
            onCancel={() => {
              transcriber.cancel(waitingFor.name);
              closeWaiting();
            }}
            onOpen={() => {
              closeWaiting();
              openTranscriptOf(waitingFor);
            }}
            onClose={closeWaiting}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen}>
        <Header status={strings.status[recorder.phase]} isBusy={busy} tag={pc ? "MNS // OWN PC ONLY" : publicFeature ? "RMN // LOCAL ONLY" : "MNS // LOCAL ONLY"} />

        <View style={styles.body}>
          <ScreenFrame />
          {tab === "record" ? (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              {alert}
              <CutPanel tone="alert" cut={8} style={styles.notice}>
                <Icon name="warning" size={22} color={colors.red} />
                <Text style={styles.noticeText}>{text.consent} {pc ? text.goesToPc : text.staysOnDevice}</Text>
              </CutPanel>

              {!isRecording && (
                <CutPanel style={styles.stack}>
                  <Text style={styles.muted}>{text.freeSpace}  <Text style={styles.strong}>{formatMegabytes(disk.free)}</Text></Text>
                  <View style={styles.blocks}>
                    {Array.from({ length: storageBlocks }, (_, index) => (
                      <View key={index} style={[styles.block, index < usedBlocks && styles.blockUsed]} />
                    ))}
                  </View>
                  <View style={styles.specs}>
                    <Text style={styles.muted}>{text.used(Math.round(usedRatio * 100))}</Text>
                    <Text style={styles.muted}>{text.rate}</Text>
                  </View>
                </CutPanel>
              )}

              <LevelGauge meter={recorder.meter} isRecording={isRecording} strings={strings.gauge} />
              {isRecording && recorder.inputName && <Text style={[styles.muted, styles.centered]}>{text.mic(recorder.inputName)}</Text>}

              {items[0] && (
                <>
                  <SectionTitle title={text.latest} />
                  {renderCard(items[0])}
                </>
              )}
            </ScrollView>
          ) : tab === "pc" && pcFeature ? (
            <pcFeature.PcScreen strings={strings} link={pcFeature.link} connection={pc} />
          ) : tab === "plans" && publicFeature ? (
            <publicFeature.PlansScreen strings={strings.plans} hours={hoursLastMonth(items, new Date())} />
          ) : (
            <View style={styles.body}>
              <LibraryBar
                count={items.length}
                selectedCount={selection && chosen.length}
                disabled={busy}
                strings={strings.library}
                onSelect={() => setSelection(new Set())}
                onSelectAll={() => setSelection(new Set(chosen.length === items.length ? [] : items.map(({ name }) => name)))}
                onRename={() => setIsRenaming(true)}
                onDelete={confirmDeleteChosen}
                onClose={() => setSelection(null)}
              />
              <FlatList
                data={items}
                keyExtractor={(item) => item.uri}
                renderItem={({ item }) => renderCard(item, () => toggle(item.name))}
                ListHeaderComponent={alert || undefined}
                ListEmptyComponent={<Text style={styles.muted}>{text.empty}</Text>}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                initialNumToRender={5}
                windowSize={5}
              />
            </View>
          )}
        </View>

        {(tab === "record" || isRecording) && (
          <View style={styles.dock}>
            <SegmentClock meter={recorder.meter} active={isRecording} strings={strings.clock} />
            {isRecording ? (
              <TacticalButton label={text.stop} icon="record" onPress={() => void recorder.stop()} />
            ) : (
              <TacticalButton label={text.start} icon="mic" disabled={busy} onPress={startRecording} />
            )}
          </View>
        )}

        {isRenaming && chosen.length > 0 && (
          <NameDialog
            title={strings.library.renameTitle}
            hint={chosen.length === 1 ? strings.library.renameHint : strings.library.renameManyHint(chosen.length)}
            initialName={chosen.length === 1 ? (titles[chosen[0].name] ?? "") : ""}
            placeholder={chosen.length === 1 ? formatRecordingTitle(chosen[0].name) : ""}
            maxLength={maxTitleLength}
            saveLabel={strings.transcript.save}
            cancelLabel={text.cancel}
            onSave={(title) => void renameChosen(title)}
            onClose={() => setIsRenaming(false)}
          />
        )}

        <View style={styles.tabBar}>
          {tabs.map(({ key, icon }) => (
            <Pressable key={key} accessibilityRole="tab" accessibilityLabel={strings.tabs[key]} accessibilityState={{ selected: tab === key }} onPress={() => openTab(key)} style={[styles.tab, tab === key && styles.tabActive]}>
              <Icon name={icon} size={30} color={tab === key ? colors.red : colors.muted} />
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <StartupGate>
      <MainScreen />
    </StartupGate>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 32, gap: 14 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  noticeText: { flex: 1, color: "#ff8a80" },
  stack: { gap: 8 },
  specs: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: 12 },
  blocks: { flexDirection: "row", gap: 2, padding: 3, borderWidth: 1, borderColor: colors.line },
  block: { flex: 1, height: 14, backgroundColor: "#1c1c1f" },
  blockUsed: { backgroundColor: colors.red },
  strong: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 18 },
  body: { flex: 1 },
  muted: { color: colors.muted },
  centered: { textAlign: "center" },
  error: { color: colors.red },
  dock: { paddingHorizontal: 22, paddingTop: 8, paddingBottom: 10, gap: 6, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.redDeep },
  tabBar: { flexDirection: "row", backgroundColor: colors.panel, borderTopWidth: 1, borderTopColor: colors.line },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12, borderTopWidth: 3, borderTopColor: "transparent" },
  tabActive: { backgroundColor: "#2a0d0e", borderTopColor: colors.red },
});
