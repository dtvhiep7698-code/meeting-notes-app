import { type LlamaContext, initLlama } from "llama.rn";
import { PcError } from "../transcript/pcClient.ts";
import { createNotesWriter } from "../transcript/notesWriter.ts";
import { clearStarted, deleteNotes, loadNotes, loadPending, loadStarted, saveNotes, savePending, saveStarted } from "../transcript/notesStore.ts";
import { loadTranscript } from "../transcript/store.ts";
import { summaryModel } from "./model.ts";
import { nativeModel } from "./modelStore.ts";
import { createSummaryJobs } from "./summaryJobs.ts";

const contextTokens = 4096;
const batchTokens = 128;

let notificationTitle = "";
let context: LlamaContext | null = null;

function stop(running: LlamaContext): void {
  try {
    void running.stopCompletion();
  } catch (error) {
    console.warn("The AI model was already closed", error);
  }
}

const jobs = createSummaryJobs({
  async complete(system, prompt, schema, maxTokens, mustStop) {
    const model = nativeModel.modelPath();
    if (!model) throw new Error("The AI model is gone");
    context ??= await initLlama({
      model,
      n_ctx: contextTokens,
      n_batch: batchTokens,
      n_ubatch: batchTokens,
      n_parallel: 1,
      n_gpu_layers: 0,
      use_mmap: true,
      use_mlock: false,
      no_extra_bufts: true,
      state_cache_budget_mb: 0,
    });
    if (mustStop()) return null;
    const active = context;
    const reply = await active.completion({
      messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      response_format: { type: "json_schema", json_schema: { strict: true, schema } },
      enable_thinking: false,
      temperature: 0,
      n_predict: maxTokens,
    }, () => {
      if (mustStop()) stop(active);
    });
    return reply.interrupted ? null : reply.content || reply.text;
  },
  interrupt() {
    if (context) stop(context);
  },
  async close() {
    const closing = context;
    context = null;
    await closing?.release();
  },
  onStart(jobId) {
    saveStarted(jobId);
    nativeModel.startWork(notificationTitle);
  },
  onIdle() {
    clearStarted();
    nativeModel.stopWork();
  },
  onFinish: () => phoneNotes.wake(),
  version: summaryModel.version,
  now: () => new Date(),
});

const thisPhone = { address: "phone", token: "" };

export const phoneNotes = createNotesWriter({
  connection: () => thisPhone,
  loadPending,
  savePending,
  loadRequest: (name) => ({ startedAt: null, segments: loadTranscript(name).segments.map(({ speaker, startMs, text }) => ({ speaker, startMs, text })) }),
  loadNotes,
  saveNotes,
  deleteNotes,
  readEngine: async () => "phone",
  async send(_, jobId, { segments }) {
    if (loadStarted() === jobId) {
      clearStarted();
      throw new PcError("stopped");
    }
    jobs.start(jobId, segments);
  },
  read: async (_, jobId) => jobs.read(jobId),
  remove: async (_, jobId) => jobs.remove(jobId),
  createJobId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
});

export const setNotesPaused = jobs.setPaused;

export function setNotesNotification(title: string): void {
  notificationTitle = title;
}
