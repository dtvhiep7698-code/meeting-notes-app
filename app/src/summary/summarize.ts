import type { ActionItem, MeetingNotes } from "../transcript/notes.ts";
import type { Segment } from "../transcript/transcript.ts";

export type Ask = (system: string, prompt: string, schema: object, maxTokens: number) => Promise<string>;

type Part = { summary: string; keyPoints: string[]; decisions: string[]; actionItems: ActionItem[] };

const partChars = 6000;
const partTokens = 1000;
const summaryTokens = 300;
const keyPointsInAll = 16;
const maxDueWords = 7;
const minSharedWords = 2;
const nearbySegments = 2;

const instructions = `You write short notes from a meeting transcript for someone who was there. Speech recognition made the transcript, so some words are wrong. It does not show who is speaking.
Use only facts that are in the transcript. Copy numbers, names and dates exactly as written.
- summary: two or three short sentences.
- key_points: the main facts, one short sentence each. Do not repeat a fact.
- decisions: only what the group clearly agreed on. Use an empty list if there are none.
- action_items: only work someone still has to do. text is one short sentence that starts with a verb. owner is the person's name if the transcript says who will do it, otherwise null. due is the deadline if the transcript states one for that work, otherwise null. Do not list finished work, refused offers or ideas the group rejected.`;

const joinInstructions = "These summaries cover one meeting, in order. Write one summary of the whole meeting in three to five short sentences. Use only what they say.";

const optionalText = { anyOf: [{ type: "string" }, { type: "null" }] };
const objectOf = (properties: Record<string, object>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const listOf = (items: object, maxItems: number) => ({ type: "array", items, maxItems });
const summarySchema = objectOf({ summary: { type: "string" } });
const partSchema = (keyPoints: number) => objectOf({
  summary: { type: "string" },
  key_points: listOf({ type: "string" }, keyPoints),
  decisions: listOf({ type: "string" }, 5),
  action_items: listOf(objectOf({ text: { type: "string" }, owner: optionalText, due: optionalText }), 8),
});

const notNames = new Set(["i", "me", "we", "us", "you", "he", "she", "they", "someone", "somebody", "anyone", "everyone", "everybody", "nobody", "team", "group", "the", "speaker", "owner", "unknown", "none", "null"]);
const timeWord = /^(mon|tues|wednes|thurs|fri|satur|sun)day$|^(january|february|march|april|may|june|july|august|september|october|november|december|today|tonight|tomorrow|morning|afternoon|evening|noon|weekend|hours?|days?|weeks?|months?|quarter|year)$|^\d/;

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

export function spokenOwner(owner: string | null, transcript: string): string | null {
  const name = owner?.trim() ?? "";
  if (!/^\p{Lu}[\p{L}'-]*( \p{Lu}[\p{L}'.-]*){0,2}$/u.test(name)) return null;
  const spoken = new Set(wordsOf(transcript));
  return wordsOf(name).every((word) => spoken.has(word) && !notNames.has(word)) ? name : null;
}

export function spokenDue(due: string | null, transcript: string): string | null {
  const words = wordsOf(due ?? "");
  if (words.length === 0 || words.length > maxDueWords || !words.some((word) => timeWord.test(word))) return null;
  const spoken = new Set(wordsOf(transcript));
  return words.every((word) => spoken.has(word)) ? due!.trim() : null;
}

export function findSource(text: string, segments: readonly Segment[]): number[] {
  const wanted = new Set(wordsOf(text).filter((word) => word.length > 3).map((word) => word.slice(0, 5)));
  let best: { shared: number; startMs: number } | null = null;
  for (const segment of segments) {
    const shared = new Set(wordsOf(segment.text).map((word) => word.slice(0, 5)).filter((word) => wanted.has(word))).size;
    if (shared >= minSharedWords && shared > (best?.shared ?? 0)) best = { shared, startMs: segment.startMs };
  }
  return best ? [best.startMs] : [];
}

export function splitSegments(segments: readonly Segment[], maxChars = partChars): Segment[][] {
  const total = segments.reduce((sum, { text }) => sum + text.length + 1, 0);
  const target = total / Math.max(1, Math.ceil(total / maxChars));
  const parts: Segment[][] = [];
  let used = 0;
  for (const segment of segments) {
    const index = Math.floor(used / target);
    (parts[index] ??= []).push(segment);
    used += segment.text.length + 1;
  }
  return parts.filter(Boolean);
}

const isText = (value: unknown): value is string => typeof value === "string";
const readTexts = (value: unknown): string[] => (Array.isArray(value) ? value.filter(isText).map((text) => text.trim()).filter(Boolean) : []);

function textAround([startMs]: number[], segments: readonly Segment[]): string {
  const index = segments.findIndex((segment) => segment.startMs === startMs);
  return index < 0 ? "" : segments.slice(Math.max(0, index - nearbySegments), index + nearbySegments + 1).map(({ text }) => text).join("\n");
}

function parsePart(reply: string, segments: readonly Segment[]): Part {
  const value = JSON.parse(reply) as Record<string, unknown>;
  if (!isText(value.summary) || !value.summary.trim()) throw new Error("The summary is missing");
  const items = Array.isArray(value.action_items) ? (value.action_items as { text: unknown; owner: unknown; due: unknown }[]) : [];
  return {
    summary: value.summary.trim(),
    keyPoints: readTexts(value.key_points),
    decisions: readTexts(value.decisions),
    actionItems: items.filter(({ text }) => isText(text) && text.trim()).map(({ text, owner, due }) => {
      const sourceMs = findSource(text as string, segments);
      const nearby = textAround(sourceMs, segments);
      return {
        text: (text as string).trim(),
        owner: spokenOwner(isText(owner) ? owner : null, nearby),
        dueText: spokenDue(isText(due) ? due : null, nearby),
        dueDate: null,
        sourceMs,
      };
    }),
  };
}

function withoutRepeats<T>(items: T[], textOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = wordsOf(textOf(item)).join(" ");
    return !seen.has(key) && seen.add(key);
  });
}

export async function summarize(
  segments: readonly Segment[],
  ask: Ask,
  onProgress: (ratio: number) => void,
): Promise<Omit<MeetingNotes, "generatedAt" | "modelVersion">> {
  const groups = splitSegments(segments);
  const schema = partSchema(Math.min(8, Math.max(2, Math.ceil(keyPointsInAll / groups.length))));

  const read = async (group: Segment[]): Promise<Part[]> => {
    const transcript = group.map(({ text }) => text).join("\n");
    const reply = await ask(instructions, `Transcript:\n${transcript}\n\nWrite the notes as JSON.`, schema, partTokens);
    try {
      return [parsePart(reply, group)];
    } catch (error) {
      if (group.length < 2 || group.length < groups[0].length / 2) throw error;
      const middle = Math.ceil(group.length / 2);
      return [...(await read(group.slice(0, middle))), ...(await read(group.slice(middle)))];
    }
  };

  const steps = groups.length + (groups.length > 1 ? 1 : 0);
  const parts: Part[] = [];
  for (const [index, group] of groups.entries()) {
    parts.push(...(await read(group)));
    onProgress((index + 1) / steps);
  }

  let summary = parts[0].summary;
  if (parts.length > 1) {
    const joined = parts.map((part) => `- ${part.summary}`).join("\n");
    const reply = JSON.parse(await ask(joinInstructions, joined, summarySchema, summaryTokens)) as { summary: unknown };
    if (!isText(reply.summary)) throw new Error("The summary is missing");
    summary = reply.summary.trim();
  }
  const actionItems = withoutRepeats(parts.flatMap((part) => part.actionItems), ({ text }) => text);
  return {
    summary,
    keyPoints: withoutRepeats(parts.flatMap((part) => part.keyPoints), String),
    decisions: withoutRepeats(parts.flatMap((part) => part.decisions), String),
    actionItems,
    openQuestions: [],
  };
}
