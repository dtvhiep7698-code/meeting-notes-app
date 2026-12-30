import type { publicFeature as PublicFeature } from "./phone/publicFeature.ts";
import type { pcFeature as PcFeature } from "./transcript/pcFeature.ts";

export const pcFeature: typeof PcFeature | null =
  process.env.EXPO_PUBLIC_EDITION === "personal" ? require("./transcript/pcFeature.ts").pcFeature : null;

export const publicFeature: typeof PublicFeature | null =
  process.env.EXPO_PUBLIC_EDITION === "personal" ? null : require("./phone/publicFeature.ts").publicFeature;

export const appTitle = publicFeature ? "RED MEMO NOTE" : "MEETING NOTES";
