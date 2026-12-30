import { formatDuration } from "../format.ts";

export type Segment = { speaker: number | null; startMs: number; endMs: number; text: string };

export type Transcript = {
  language: string;
  durationMs: number;
  segments: Segment[];
  speakerNames: Record<string, string>;
};

export type SpeakerLabels = { speaker: (number: number) => string; unknownSpeaker: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSegment(value: unknown): Segment {
  if (!isRecord(value)) throw new Error("Invalid segment");
  const { speaker, startMs, endMs, text } = value;
  if (speaker !== null && !Number.isInteger(speaker)) throw new Error("Invalid speaker");
  if (typeof startMs !== "number" || typeof endMs !== "number" || typeof text !== "string") throw new Error("Invalid segment");
  return { speaker: speaker as number | null, startMs, endMs, text };
}

export function parseTranscript(value: unknown): Transcript {
  if (!isRecord(value) || typeof value.language !== "string" || typeof value.durationMs !== "number" || !Array.isArray(value.segments)) {
    throw new Error("Invalid transcript");
  }
  const names = isRecord(value.speakerNames) ? Object.entries(value.speakerNames) : [];
  return {
    language: value.language,
    durationMs: value.durationMs,
    segments: value.segments.map(parseSegment),
    speakerNames: Object.fromEntries(names.filter((entry): entry is [string, string] => typeof entry[1] === "string")),
  };
}

export function speakerLabel(transcript: Transcript, speaker: number | null, labels: SpeakerLabels): string {
  if (speaker === null) return labels.unknownSpeaker;
  return transcript.speakerNames[speaker] ?? labels.speaker(speaker);
}

export function renameSpeaker(transcript: Transcript, speaker: number, name: string): Transcript {
  const { [speaker]: _, ...others } = transcript.speakerNames;
  const trimmed = name.trim();
  return { ...transcript, speakerNames: trimmed ? { ...others, [speaker]: trimmed } : others };
}

export function countSpeakers(transcript: Transcript): number {
  return new Set(transcript.segments.map(({ speaker }) => speaker).filter((speaker) => speaker !== null)).size;
}

export function transcriptText(title: string, transcript: Transcript, labels: SpeakerLabels): string {
  const hasSpeakers = countSpeakers(transcript) > 0;
  const lines = transcript.segments.map(({ startMs, speaker, text }) =>
    [`[${formatDuration(startMs)}]`, hasSpeakers && `${speakerLabel(transcript, speaker, labels)}:`, text].filter(Boolean).join(" "),
  );
  return `${title}\n\n${lines.join("\n")}\n`;
}
