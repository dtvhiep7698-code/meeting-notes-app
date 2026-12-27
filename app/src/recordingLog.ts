export type LogEvent =
  | { type: "started"; atMs: number }
  | { type: "stopped"; atMs: number; reason: "user" | "system" }
  | { type: "app_state"; atMs: number; state: string }
  | { type: "level"; atMs: number; db: number; fileSize: number }
  | { type: "input"; atMs: number; name: string }
  | { type: "error"; atMs: number; message: string };

export type LogSummary = {
  observedMs: number | null;
  stopReason: "user" | "system" | null;
  silentMs: number;
  loudestDb: number | null;
  longestSampleGapMs: number;
  errors: string[];
};

const silenceDb = -100;
const maxCountedGapMs = 3000;

export function parseLog(text: string): LogEvent[] {
  return text.split("\n").flatMap((line) => {
    try {
      const value: unknown = JSON.parse(line);
      const isEvent = typeof value === "object" && value !== null && "type" in value && "atMs" in value;
      return isEvent ? [value as LogEvent] : [];
    } catch {
      return [];
    }
  });
}

export function summarizeLog(events: LogEvent[]): LogSummary {
  const started = events.find((event) => event.type === "started");
  const last = events.at(-1);
  const stopped = events.findLast((event) => event.type === "stopped");
  const levels = events.filter((event) => event.type === "level");
  let silentMs = 0;
  let longestSampleGapMs = 0;
  levels.forEach((level, position) => {
    const previous = levels[position - 1];
    if (!previous) return;
    const gap = level.atMs - previous.atMs;
    longestSampleGapMs = Math.max(longestSampleGapMs, gap);
    if (gap <= maxCountedGapMs && level.db <= silenceDb && previous.db <= silenceDb) silentMs += gap;
  });
  return {
    observedMs: started && last ? (stopped ?? last).atMs - started.atMs : null,
    stopReason: stopped?.reason ?? null,
    silentMs,
    loudestDb: levels.length > 0 ? levels.reduce((max, level) => Math.max(max, level.db), -Infinity) : null,
    longestSampleGapMs,
    errors: events.flatMap((event) => (event.type === "error" ? [event.message] : [])),
  };
}
