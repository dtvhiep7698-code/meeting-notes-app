import { WaitingAd } from "../ads/WaitingAd.tsx";
import { PlansScreen } from "../plans/PlansScreen.tsx";
import { LockedNotes } from "./LockedNotes.tsx";
import { createPhoneTranscriber } from "./phoneTranscriber.ts";

export const publicFeature = { PlansScreen, LockedNotes, WaitingAd, transcriber: createPhoneTranscriber(() => {}) };
