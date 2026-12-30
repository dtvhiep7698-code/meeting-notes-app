import { createPhoneTranscriber } from "../phone/phoneTranscriber.ts";
import { NotesPanel } from "./NotesPanel.tsx";
import { PcScreen } from "./PcScreen.tsx";
import { pcLink, pcNotes } from "./pcLink.ts";

export const pcFeature = { PcScreen, NotesPanel, transcriber: createPhoneTranscriber(pcNotes.forget), notes: pcNotes, link: pcLink };
