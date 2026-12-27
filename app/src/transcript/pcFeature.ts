import { NotesPanel } from "./NotesPanel.tsx";
import { PcScreen } from "./PcScreen.tsx";
import { pcNotes, pcTranscriber } from "./pcTranscriber.ts";

export const pcFeature = { PcScreen, NotesPanel, transcriber: pcTranscriber, notes: pcNotes };
