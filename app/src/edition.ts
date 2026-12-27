import type { pcFeature as PcFeature } from "./transcript/pcFeature.ts";

export const pcFeature: typeof PcFeature | null =
  process.env.EXPO_PUBLIC_EDITION === "personal" ? require("./transcript/pcFeature.ts").pcFeature : null;
