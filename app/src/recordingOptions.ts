import type { RecordingOptions } from "expo-audio";

export function buildRecordingOptions(fileName?: string): RecordingOptions {
  return {
    directory: "document",
    fileName,
    extension: ".aac",
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 48000,
    isMeteringEnabled: true,
    android: {
      outputFormat: "aac_adts",
      audioEncoder: "aac",
    },
    ios: {
      audioQuality: 96,
      outputFormat: "aac ",
      linearPCMBitDepth: 16,
      linearPCMIsBigEndian: false,
      linearPCMIsFloat: false,
    },
    web: {},
  };
}

export function buildFileName(now: Date): string {
  return now.toISOString().replace(/[:.]/g, "-");
}
