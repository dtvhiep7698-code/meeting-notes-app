import { requireNativeModule } from "expo";
import { type Download, createModelStore } from "./createModelStore.ts";
import type { Specs } from "./specs.ts";

type SummaryModelModule = {
  specs: () => Specs;
  modelPath: () => string | null;
  startDownload: (url: string, title: string) => void;
  readDownload: () => Download | null;
  removeDownload: () => void;
  finishDownload: (bytes: number, sha256: string) => Promise<boolean>;
  removeModel: () => void;
  startWork: (title: string) => void;
  stopWork: () => void;
};

export const nativeModel = requireNativeModule<SummaryModelModule>("SummaryModel");

export const modelStore = createModelStore(nativeModel);
