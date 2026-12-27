import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SeekBar } from "../SeekBar.tsx";
import { formatDuration, formatMegabytes, formatRecordingTitle, recordingStart } from "../format.ts";
import type { Strings } from "../i18n/strings.ts";
import type { RecordingItem, RecordingReport } from "../recordings.ts";
import type { useRecordingPlayer } from "../useRecordingPlayer.ts";
import { CutPanel } from "./CutPanel.tsx";
import { Icon } from "./Icon.tsx";
import { IconButton } from "./TacticalButton.tsx";
import { colors, fonts } from "./theme.ts";

type Playback = NonNullable<ReturnType<typeof useRecordingPlayer>["view"]>;

function ReportRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reportRow}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function Report({ name, report, strings }: { name: string; report: RecordingReport; strings: Strings["report"] }) {
  const { log, audioMs, format } = report;
  const stopReasons = { user: strings.byUser, system: strings.bySystem };
  const seconds = (ms: number) => strings.seconds((ms / 1000).toFixed(0));
  const difference = audioMs !== null && log.observedMs !== null ? audioMs - log.observedMs : null;
  const createdAt = recordingStart(name) ? formatRecordingTitle(name) : strings.unknown;
  return (
    <View style={styles.report}>
      <ReportRow label={strings.created} value={createdAt} />
      <Text style={[styles.value, !report.readable && styles.error]}>
        {report.readable ? strings.readable : strings.unreadable}:{" "}
        {format.kind === "aac"
          ? strings.aac(format.sampleRate, format.frameCount, format.skippedBytes, format.incompleteTailBytes)
          : format.hasIndex ? strings.hasIndex : strings.noIndex}
      </Text>
      <ReportRow label={strings.audio} value={audioMs === null ? strings.unknown : formatDuration(audioMs)} />
      <ReportRow label={strings.clock} value={log.observedMs === null ? strings.unknown : formatDuration(log.observedMs)} />
      <ReportRow label={strings.difference} value={difference === null ? strings.unknown : strings.seconds((difference / 1000).toFixed(1))} />
      <ReportRow label={strings.loudest} value={log.loudestDb === null ? strings.unknown : `${log.loudestDb.toFixed(0)} dB`} />
      <ReportRow label={strings.silent} value={seconds(log.silentMs)} />
      <ReportRow label={strings.longestGap} value={seconds(log.longestSampleGapMs)} />
      <ReportRow label={strings.stoppedBy} value={log.stopReason === null ? strings.killed : stopReasons[log.stopReason]} />
      {log.errors.map((error, index) => <Text key={index} style={styles.error}>{error}</Text>)}
    </View>
  );
}

export function RecordingCard({ item, title, isSelected, playback, report, disabled, strings, transcriptButton, transcriptProgress, onSelect, onPlay, onStop, onInspect, onShare, onDelete }: {
  item: RecordingItem;
  title: string | undefined;
  isSelected: boolean | null;
  playback: Playback | null;
  report: RecordingReport | undefined;
  disabled: boolean;
  strings: Strings;
  transcriptButton: ReactNode;
  transcriptProgress: ReactNode;
  onSelect?: () => void;
  onPlay: (startMs?: number) => void;
  onStop: () => void;
  onInspect: () => void;
  onShare: () => void;
  onDelete: () => void;
}) {
  const isActive = playback?.phase === "loading" || playback?.phase === "playing";
  const text = strings.card;
  const date = formatRecordingTitle(item.name);
  const summary = (
    <>
      <Text style={styles.title}>{title ?? date}</Text>
      <View style={styles.meta}>
        {title && <Text style={styles.muted}>{date}</Text>}
        <Text style={styles.badge}>{item.name.endsWith(".aac") ? "AAC" : "M4A"}</Text>
        <Text style={styles.muted}>{formatMegabytes(item.size)}</Text>
      </View>
    </>
  );
  if (isSelected !== null) {
    return (
      <Pressable accessibilityRole="checkbox" accessibilityLabel={title ?? date} accessibilityState={{ checked: isSelected }} onPress={onSelect}>
        <CutPanel style={[styles.card, styles.selectable, !isSelected && styles.unselected]}>
          <Icon name={isSelected ? "checked" : "unchecked"} size={28} color={isSelected ? colors.red : colors.muted} />
          <View style={styles.summary}>{summary}</View>
        </CutPanel>
      </Pressable>
    );
  }
  return (
    <CutPanel style={styles.card}>
      <Pressable accessible={false} disabled={disabled || !onSelect} onLongPress={onSelect} style={styles.summary}>{summary}</Pressable>
      <View style={styles.actions}>
        <IconButton label={isActive ? text.stop : text.play} icon={isActive ? "stop" : "play"} active disabled={disabled} onPress={() => (isActive ? onStop() : onPlay())} />
        {transcriptButton}
        <IconButton label={text.inspect} icon="info" active={report !== undefined} disabled={disabled} onPress={onInspect} />
        <IconButton label={text.share} icon="share" disabled={disabled} onPress={onShare} />
        <IconButton label={text.delete} icon="trash" disabled={disabled} onPress={onDelete} />
      </View>
      {transcriptProgress}
      {playback && playback.durationMs !== null && playback.phase !== "failed" && (
        <SeekBar positionMs={playback.positionMs} durationMs={playback.durationMs} strings={strings.seek} onSeek={(startMs) => { if (!disabled) onPlay(startMs); }} />
      )}
      {playback && (
        <Text style={playback.phase === "failed" ? styles.error : styles.muted}>
          {playback.phase === "failed" ? text.playFailed(playback.message ?? "") : text[playback.phase]}
        </Text>
      )}
      {report && <Report name={item.name} report={report} strings={strings.report} />}
    </CutPanel>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, borderLeftWidth: 4, borderLeftColor: colors.red },
  selectable: { flexDirection: "row", alignItems: "center", gap: 14 },
  unselected: { borderLeftColor: colors.steelEdge },
  summary: { flexShrink: 1, gap: 8 },
  title: { color: colors.text, fontFamily: fonts.condensed, fontWeight: "700", fontSize: 20 },
  meta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  badge: { color: colors.red, borderWidth: 1, borderColor: colors.red, borderRadius: 3, paddingHorizontal: 6, fontFamily: fonts.condensed, fontWeight: "700" },
  actions: { flexDirection: "row", justifyContent: "space-between" },
  muted: { color: colors.muted },
  value: { color: colors.text },
  error: { color: colors.red },
  report: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, gap: 3 },
  reportRow: { flexDirection: "row", justifyContent: "space-between" },
});
