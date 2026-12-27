import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStrings } from "./i18n/useStrings.ts";
import { describeStall, interpretPlayback } from "./playback.ts";
import { clearPlaybackClips, openPlaybackSource } from "./playbackSource.ts";
import type { RecordingItem } from "./recordings.ts";

type PlaybackView = {
  uri: string;
  phase: "loading" | "playing" | "finished" | "failed";
  positionMs: number;
  durationMs: number | null;
  message: string | null;
};

const stallTimeoutMs = 4000;
const updateIntervalMs = 250;

export function useRecordingPlayer() {
  const { player: strings } = useStrings();
  const [view, setView] = useState<PlaybackView | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const requestRef = useRef(0);

  const releasePlayer = useCallback(() => {
    requestRef.current += 1;
    cleanupRef.current?.();
    cleanupRef.current = null;
  }, []);

  const stop = useCallback(() => {
    releasePlayer();
    setView(null);
  }, [releasePlayer]);

  const play = useCallback(
    async (item: RecordingItem, startMs = 0) => {
      const { uri } = item;
      releasePlayer();
      const request = requestRef.current;
      setView((current) => ({
        uri,
        phase: "loading",
        positionMs: startMs,
        durationMs: current?.uri === uri ? current.durationMs : null,
        message: null,
      }));

      const end = (phase: "finished" | "failed", message: string | null) => {
        if (requestRef.current !== request) return;
        releasePlayer();
        setView((current) => {
          const durationMs = current?.durationMs ?? null;
          const positionMs = phase === "finished" && durationMs !== null ? durationMs : (current?.positionMs ?? 0);
          return { uri, phase, positionMs, durationMs, message };
        });
      };

      try {
        await setAudioModeAsync({
          allowsRecording: false,
          allowsBackgroundRecording: false,
          shouldPlayInBackground: false,
          playsInSilentMode: true,
          interruptionMode: "doNotMix",
        });
        if (requestRef.current !== request) return;

        const source = openPlaybackSource(item, startMs);
        cleanupRef.current = source.dispose;
        const { durationMs, fileStartMs, seekMs } = source;
        setView({ uri, phase: "loading", positionMs: fileStartMs + seekMs, durationMs, message: null });

        const player = createAudioPlayer(source.uri, { updateInterval: updateIntervalMs });
        let progressed = false;
        const watchdog = setTimeout(() => {
          if (!progressed) end("failed", describeStall(player.currentStatus, strings));
        }, stallTimeoutMs);
        const subscription = player.addListener("playbackStatusUpdate", (status) => {
          if (requestRef.current !== request) return;
          const outcome = interpretPlayback(status);
          if (outcome.kind === "failed") end("failed", outcome.message);
          else if (outcome.kind === "finished") end("finished", null);
          else if (outcome.kind === "playing") {
            if (outcome.positionMs > seekMs) progressed = true;
            setView({ uri, phase: "playing", positionMs: fileStartMs + outcome.positionMs, durationMs, message: null });
          }
        });
        cleanupRef.current = () => {
          clearTimeout(watchdog);
          subscription.remove();
          player.pause();
          player.release();
          source.dispose();
        };
        player.volume = 1;
        if (seekMs > 0) await player.seekTo(seekMs / 1000);
        if (requestRef.current !== request) return;
        player.play();
      } catch (error) {
        end("failed", error instanceof Error ? error.message : String(error));
      }
    },
    [releasePlayer, strings],
  );

  useEffect(() => {
    try {
      clearPlaybackClips();
    } catch (error) {
      console.warn(error);
    }
    return releasePlayer;
  }, [releasePlayer]);

  return { view, play, stop };
}
