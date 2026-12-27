import type { Strings } from "./i18n/strings.ts";

export type PlaybackSnapshot = {
  playing: boolean;
  isLoaded: boolean;
  playbackState: string;
  currentTime: number;
  didJustFinish: boolean;
  error: string | null;
};

export type PlaybackOutcome =
  | { kind: "loading" }
  | { kind: "playing"; positionMs: number }
  | { kind: "finished" }
  | { kind: "failed"; message: string };

export function interpretPlayback(snapshot: PlaybackSnapshot): PlaybackOutcome {
  if (snapshot.error) return { kind: "failed", message: snapshot.error };
  if (snapshot.didJustFinish) return { kind: "finished" };
  if (snapshot.playing && snapshot.isLoaded) {
    return { kind: "playing", positionMs: Math.round(snapshot.currentTime * 1000) };
  }
  return { kind: "loading" };
}

export function describeStall(snapshot: PlaybackSnapshot, strings: Strings["player"]): string {
  if (snapshot.isLoaded && !snapshot.playing) {
    return strings.refused;
  }
  if (snapshot.playing) return strings.stuck;
  return strings.unopened(snapshot.playbackState);
}

export function positionAt(x: number, width: number, durationMs: number): number {
  if (width <= 0) return 0;
  return Math.round(Math.min(1, Math.max(0, x / width)) * durationMs);
}
