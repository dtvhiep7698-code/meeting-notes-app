import { AiScreen } from "../summary/AiScreen.tsx";
import { PhoneNotesPanel } from "../summary/PhoneNotesPanel.tsx";
import { phoneNotes, setNotesNotification, setNotesPaused } from "../summary/phoneNotes.ts";
import { createPhoneTranscriber } from "./phoneTranscriber.ts";

export const publicFeature = {
  AiScreen,
  NotesPanel: PhoneNotesPanel,
  transcriber: createPhoneTranscriber(phoneNotes.forget),
  notes: phoneNotes,
  setNotesNotification,
  setNotesPaused,
};
