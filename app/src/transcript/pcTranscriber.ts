import { Directory, File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { buildNotesRequest } from "./notes.ts";
import { deleteNotes, loadNotes, loadPending, saveNotes, savePending } from "./notesStore.ts";
import { type NotesWriter, createNotesWriter } from "./notesWriter.ts";
import { type PcConnection, PcError, errorForStatus, pcUrl, readJob, readNotes, readNotesEngine, readResult, removeJob, removeNotes, sendNotes, uploadPath } from "./pcClient.ts";
import { deleteTranscript, listTranscripts, loadQueue, loadTranscript, saveQueue, saveTranscript } from "./store.ts";
import { type Transcriber, createTranscriber } from "./transcriber.ts";

const connectionKey = "pc-connection";

function loadConnection(): PcConnection | null {
  try {
    const saved = SecureStore.getItem(connectionKey);
    return saved ? (JSON.parse(saved) as PcConnection) : null;
  } catch {
    return null;
  }
}

const createJobId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`;

export const pcTranscriber: Transcriber = createTranscriber({
  loadConnection,
  saveConnection: (connection) => SecureStore.setItem(connectionKey, connection ? JSON.stringify(connection) : ""),
  loadQueue,
  saveQueue,
  listTranscripts,
  saveTranscript(name, transcript) {
    saveTranscript(name, transcript);
    pcNotes.forget(name);
  },
  deleteTranscript(name) {
    pcNotes.forget(name);
    deleteTranscript(name);
  },
  readJob,
  readResult,
  removeJob,
  createJobId,
  async upload({ address, token }, { name, jobId, speakerCount }, onProgress, signal) {
    const file = new File(new Directory(Paths.document, "Audio"), name);
    if (!file.exists) throw new PcError("rejected", "The recording is gone");
    let status: number;
    try {
      const result = await file.upload(pcUrl(address, uploadPath(jobId, speakerCount)), {
        httpMethod: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
        signal,
        onProgress: ({ bytesSent, totalBytes }) => onProgress(totalBytes > 0 ? Math.min(1, bytesSent / totalBytes) : 0),
      });
      status = result.status;
    } catch (error) {
      throw new PcError("offline", error instanceof Error ? error.message : String(error));
    }
    const failure = errorForStatus(status);
    if (failure) throw failure;
  },
});

export const pcNotes: NotesWriter = createNotesWriter({
  connection: () => pcTranscriber.read().connection,
  loadPending,
  savePending,
  loadRequest: (name) => buildNotesRequest(name, loadTranscript(name)),
  loadNotes,
  saveNotes,
  deleteNotes,
  send: (connection, jobId, request, engine) => sendNotes(connection, jobId, JSON.stringify({ ...request, ...(engine && { engine }) })),
  read: readNotes,
  readEngine: readNotesEngine,
  remove: removeNotes,
  createJobId,
});
