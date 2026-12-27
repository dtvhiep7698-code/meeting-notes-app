import type { Strings } from "../i18n/strings.ts";
import { formatDuration, recordingStart } from "../format.ts";
import type { Transcript } from "./transcript.ts";

export type ActionItem = {
  text: string;
  owner: string | null;
  dueText: string | null;
  dueDate: string | null;
  sourceMs: number[];
};

export type MeetingNotes = {
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: ActionItem[];
  openQuestions: string[];
  generatedAt: string;
  modelVersion: string;
};

export type NotesRequest = {
  startedAt: string | null;
  segments: { speaker: number | null; startMs: number; text: string }[];
};

function fail(): never {
  throw new Error("Invalid notes");
}

const readText = (value: unknown): string => (typeof value === "string" ? value : fail());
const readOptional = (value: unknown): string | null => (value === null ? null : readText(value));
const readList = <T>(value: unknown, read: (item: unknown) => T): T[] => (Array.isArray(value) ? value.map(read) : fail());
const readRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : fail();

function parseActionItem(value: unknown): ActionItem {
  const item = readRecord(value);
  return {
    text: readText(item.text),
    owner: readOptional(item.owner),
    dueText: readOptional(item.dueText),
    dueDate: readOptional(item.dueDate),
    sourceMs: readList(item.sourceMs, (ms) => (typeof ms === "number" ? ms : fail())),
  };
}

export function parseNotes(value: unknown): MeetingNotes {
  const notes = readRecord(value);
  return {
    summary: readText(notes.summary),
    keyPoints: readList(notes.keyPoints, readText),
    decisions: readList(notes.decisions, readText),
    actionItems: readList(notes.actionItems, parseActionItem),
    openQuestions: readList(notes.openQuestions, readText),
    generatedAt: readText(notes.generatedAt),
    modelVersion: readText(notes.modelVersion),
  };
}

export function localIso(date: Date, offsetMinutes = -date.getTimezoneOffset()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const size = Math.abs(offsetMinutes);
  const local = new Date(date.getTime() + offsetMinutes * 60_000).toISOString().slice(0, 19);
  return `${local}${offsetMinutes < 0 ? "-" : "+"}${pad(Math.floor(size / 60))}:${pad(size % 60)}`;
}

export function buildNotesRequest(name: string, transcript: Transcript): NotesRequest {
  const start = recordingStart(name);
  return {
    startedAt: start && localIso(start),
    segments: transcript.segments.map(({ speaker, startMs, text }) => ({ speaker, startMs: Math.round(startMs), text })),
  };
}

export function withSpeakerNames(notes: MeetingNotes, names: Transcript["speakerNames"]): MeetingNotes {
  const rename = (text: string) => text.replace(/\bSpeaker (\d+)\b/g, (label, number: string) => names[number] ?? label);
  return {
    ...notes,
    summary: rename(notes.summary),
    keyPoints: notes.keyPoints.map(rename),
    decisions: notes.decisions.map(rename),
    openQuestions: notes.openQuestions.map(rename),
    actionItems: notes.actionItems.map((item) => ({ ...item, text: rename(item.text), owner: item.owner && rename(item.owner) })),
  };
}

export function formatDue({ dueText, dueDate }: ActionItem): string | null {
  const date = dueDate && dueDate.split("-").reverse().join("/");
  if (dueText && date) return `${dueText} (${date})`;
  return dueText ?? date;
}

export function notesText(title: string, notes: MeetingNotes, labels: Strings["notes"]): string {
  const list = (heading: string, lines: string[]) => (lines.length > 0 ? `\n${heading}\n${lines.map((line) => `- ${line}`).join("\n")}\n` : "");
  const actions = notes.actionItems.map((item) => {
    const details = [`${labels.owner}: ${item.owner ?? labels.notStated}`, `${labels.due}: ${formatDue(item) ?? labels.notStated}`];
    return `${item.text} (${details.join("; ")}) [${item.sourceMs.map(formatDuration).join(", ")}]`;
  });
  return [
    `${title}\n\n${labels.summary}\n${notes.summary}\n`,
    list(labels.keyPoints, notes.keyPoints),
    list(labels.decisions, notes.decisions),
    list(labels.actionItems, actions),
    list(labels.openQuestions, notes.openQuestions),
  ].join("");
}
