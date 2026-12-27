import {
  type RecordingStatus,
  requestNotificationPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { Strings } from "./i18n/strings.ts";
import { useStrings } from "./i18n/useStrings.ts";
import { createMeter } from "./meter.ts";
import { buildFileName, buildRecordingOptions } from "./recordingOptions.ts";
import type { LogEvent } from "./recordingLog.ts";
import { appendLog } from "./recordings.ts";
import { gaugeBars } from "./ui/gaugeBars.ts";
import { pushLevel } from "./ui/level.ts";

type Phase = "idle" | "starting" | "recording" | "stopping";
type Session = { name: string; startedAtMs: number };

const initialOptions = buildRecordingOptions();
const operationTimeoutMs = 10_000;
const meterIntervalMs = 200;
const logIntervalMs = 1000;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function withTimeout<T>(operation: Promise<T>, label: string, strings: Strings["recorder"]): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(strings.timeout(label))), operationTimeoutMs);
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function useMeetingRecorder(onFinished: (name: string) => void) {
  const { recorder: strings } = useStrings();
  const [phase, setPhase] = useState<Phase>("idle");
  const [meter] = useState(createMeter);
  const [inputName, setInputName] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const sessionRef = useRef<Session | null>(null);
  const statusHandlerRef = useRef<(status: RecordingStatus) => void>(() => {});
  const recorder = useAudioRecorder(initialOptions, (status) => statusHandlerRef.current(status));

  const changePhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const log = useCallback((event: LogEvent) => {
    const session = sessionRef.current;
    if (!session) return;
    try {
      appendLog(session.name, event);
    } catch (error) {
      setMessage(strings.logFailed(messageOf(error)));
    }
  }, [strings]);

  const finish = useCallback(
    (reason: "user" | "system", errorMessage: string | null) => {
      const session = sessionRef.current;
      if (!session) return;
      if (errorMessage) log({ type: "error", atMs: Date.now(), message: errorMessage });
      log({ type: "stopped", atMs: Date.now(), reason });
      sessionRef.current = null;
      changePhase("idle");
      meter.reset();
      setInputName(null);
      if (errorMessage) setMessage(errorMessage);
      else if (reason === "system") setMessage(strings.stoppedOutside);
      onFinished(session.name);
    },
    [changePhase, log, meter, onFinished, strings],
  );

  statusHandlerRef.current = (status) => {
    if (status.isFinished && phaseRef.current === "recording") {
      finish("system", status.hasError ? (status.error ?? strings.failed) : null);
      if (status.hasError) recorder.stop().catch(() => {});
    }
  };

  const start = useCallback(
    async (): Promise<boolean> => {
      if (phaseRef.current !== "idle") return false;
      changePhase("starting");
      setMessage(null);
      try {
        const microphone = await requestRecordingPermissionsAsync();
        if (!microphone.granted) throw new Error(strings.noMicrophone);
        await requestNotificationPermissionsAsync();
        await setAudioModeAsync({ allowsRecording: true, allowsBackgroundRecording: true });
        const baseName = buildFileName(new Date());
        const options = buildRecordingOptions(baseName);
        await withTimeout(recorder.prepareToRecordAsync(options), "prepareToRecordAsync", strings);
        recorder.record();
        const startedAtMs = Date.now();
        sessionRef.current = { name: `${baseName}${options.extension}`, startedAtMs };
        log({ type: "started", atMs: startedAtMs });
        meter.reset();
        changePhase("recording");
        return true;
      } catch (error) {
        await recorder.stop().catch(() => {});
        setMessage(messageOf(error));
        changePhase("idle");
        return false;
      }
    },
    [changePhase, log, meter, recorder, strings],
  );

  const stop = useCallback(async (): Promise<boolean> => {
    if (phaseRef.current !== "recording") return false;
    changePhase("stopping");
    try {
      await withTimeout(recorder.stop(), "stop", strings);
      finish("user", null);
      return true;
    } catch (error) {
      finish("user", messageOf(error));
      return false;
    }
  }, [changePhase, finish, recorder, strings]);

  useEffect(() => {
    if (phase !== "recording") return;
    let lastInputName: string | null = null;
    let lastLogAtMs = Date.now();
    let loudestDb: number | null = null;
    const sample = () => {
      const session = sessionRef.current;
      if (!session) return;
      const now = Date.now();
      const isLogDue = now - lastLogAtMs >= logIntervalMs - meterIntervalMs / 2;
      if (AppState.currentState !== "active" && !isLogDue) return;
      const state = recorder.getStatus();
      const db = state.metering ?? null;
      if (db !== null) loudestDb = Math.max(loudestDb ?? db, db);
      meter.update({
        elapsedMs: now - session.startedAtMs,
        levelDb: db,
        history: pushLevel(meter.read().history, db, gaugeBars),
      });
      if (!isLogDue) return;
      log({ type: "level", atMs: now, db: loudestDb ?? 0, fileSize: state.fileSize });
      lastLogAtMs = now;
      loudestDb = null;
      recorder
        .getCurrentInput()
        .then((input) => {
          if (input.name === lastInputName || sessionRef.current !== session) return;
          lastInputName = input.name;
          setInputName(input.name);
          log({ type: "input", atMs: Date.now(), name: input.name });
        })
        .catch(() => {});
    };
    const timer = setInterval(sample, meterIntervalMs);
    const subscription = AppState.addEventListener("change", (state) => {
      log({ type: "app_state", atMs: Date.now(), state });
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [log, meter, phase, recorder]);

  return { phase, meter, inputName, message, start, stop };
}
