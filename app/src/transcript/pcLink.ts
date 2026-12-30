import * as SecureStore from "expo-secure-store";
import { buildNotesRequest } from "./notes.ts";
import { deleteNotes, loadNotes, loadPending, saveNotes, savePending } from "./notesStore.ts";
import { type NotesWriter, createNotesWriter } from "./notesWriter.ts";
import { type PcConnection, readNotes, readNotesEngine, removeNotes, sendNotes } from "./pcClient.ts";
import { loadTranscript } from "./store.ts";

const connectionKey = "pc-connection";

function loadConnection(): PcConnection | null {
  try {
    const saved = SecureStore.getItem(connectionKey);
    return saved ? (JSON.parse(saved) as PcConnection) : null;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
let connection = loadConnection();

export const pcLink = {
  read: () => connection,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  change(next: PcConnection | null) {
    SecureStore.setItem(connectionKey, next ? JSON.stringify(next) : "");
    connection = next;
    for (const listener of listeners) listener();
    pcNotes.wake();
  },
};

export const pcNotes: NotesWriter = createNotesWriter({
  connection: pcLink.read,
  loadPending,
  savePending,
  loadRequest: (name) => buildNotesRequest(name, loadTranscript(name)),
  loadNotes,
  saveNotes,
  deleteNotes,
  send: (target, jobId, request, engine) => sendNotes(target, jobId, JSON.stringify({ ...request, ...(engine && { engine }) })),
  read: readNotes,
  readEngine: readNotesEngine,
  remove: removeNotes,
  createJobId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`,
});
