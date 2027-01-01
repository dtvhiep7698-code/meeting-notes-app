import { requireNativeModule } from "expo";
import { Directory, File, Paths } from "expo-file-system";
import { type JobStatus, PcError } from "../transcript/pcClient.ts";
import { pickSpokenLanguage } from "../transcript/spokenLanguage.ts";
import { deleteTranscript, listTranscripts, loadQueue, saveQueue, saveTranscript } from "../transcript/store.ts";
import { type Transcriber, createTranscriber } from "../transcript/transcriber.ts";

type PhoneTranscriberModule = {
  start: (jobId: string, uri: string, title: string) => void;
  read: (jobId: string) => JobStatus | null;
  result: (jobId: string) => string;
  remove: (jobId: string) => void;
};

const phone = requireNativeModule<PhoneTranscriberModule>("PhoneTranscriber");
const thisPhone = { address: "phone", token: "" };
let notificationTitle = "";

export function setNotificationTitle(title: string): void {
  notificationTitle = title;
}

export const createPhoneTranscriber = (forgetNotes: (name: string) => void): Transcriber => createTranscriber({
  loadConnection: () => thisPhone,
  saveConnection: () => {},
  loadQueue,
  saveQueue,
  listTranscripts,
  saveTranscript(name, transcript) {
    saveTranscript(name, transcript);
    forgetNotes(name);
  },
  deleteTranscript(name) {
    forgetNotes(name);
    deleteTranscript(name);
  },
  readJob: async (_, jobId) => phone.read(jobId),
  readResult: async (_, jobId) => pickSpokenLanguage(JSON.parse(phone.result(jobId))),
  removeJob: async (_, jobId) => phone.remove(jobId),
  createJobId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
  async upload(_, { name, jobId }) {
    const file = new File(new Directory(Paths.document, "Audio"), name);
    if (!file.exists) throw new PcError("rejected", "The recording is gone");
    phone.start(jobId, file.uri, notificationTitle);
  },
});
