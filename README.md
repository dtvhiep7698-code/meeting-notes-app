# Meeting Notes

Record a meeting on an Android phone, get a transcript with speakers and timestamps, and turn it into structured notes. In the personal edition, transcription and notes run on your own Windows PC.

> Status: work in progress (0.8.0). Tested mostly on an Android 12 emulator, partly on a real Android 12 phone. AI notes have not been tried on a real meeting yet.

## Features

- Records to the phone first, with no network needed
- Playback with a seek bar, rename, multi-select and delete
- Transcript with speaker labels and timestamps, tuned for English, with Vietnamese as the second language
- AI notes in English: summary, decisions and action items. Owners and deadlines that were not stated stay empty
- App language follows the phone: Vietnamese or English

## How it works

```text
Android phone                         Windows PC
record -> save on phone --Wi-Fi/HTTPS--> Whisper + speaker separation -> transcript
transcript ---------------Wi-Fi/HTTPS--> Gemma 4 E4B (or Claude API)  -> notes
```

| Folder | Contents |
|---|---|
| `app/` | Android app: Expo, React Native, TypeScript |
| `pc/` | Meeting Notes PC: Python 3.12, faster-whisper, llama.cpp |
| `backend/` | Empty, reserved for the cloud version |
| `docs/` | Architecture, decision records (ADR), test results (Vietnamese) |

## Two editions

| Edition | Transcript and notes |
|---|---|
| `personal` | Yes, through your own PC |
| `public` | Locked, recorder only for now |

## Set up the PC app

Requirements: Windows and [uv](https://docs.astral.sh/uv/). Developed on an NVIDIA RTX 2060 (6 GB) with 16 GB RAM; other hardware is untested.

1. Install the Python packages, the speech models and a local certificate:

   ```powershell
   powershell -ExecutionPolicy Bypass -File pc\setup.ps1
   ```

2. For Gemma notes, install [LM Studio](https://lmstudio.ai) and download `gemma-4-E4B-it` (Q4_K_M) and its CUDA runtime. LM Studio only provides the files and does not need to be open. If Gemma is loaded there, eject it first.
3. Open `pc\MeetingNotesPC.vbs` and pair the phone with the code it shows.

Claude is optional. Choose it in Meeting Notes PC and paste your own API key there.

## Build the Android app

Run `pc\setup.ps1` first. It creates `app/certs/pc-ca.pem`, which ties a personal APK to that one PC. You also need Node.js, JDK 17 and the Android SDK. In a Linux shell:

```bash
cd app
npm ci
export EXPO_PUBLIC_EDITION=personal   # or public
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

These builds are signed with the standard React Native debug key. Create a private release key before publishing to a store.

## Tests

```powershell
cd app; npm ci; npm run typecheck; npm test
```

```powershell
cd pc; & "$HOME\.meeting-notes-pc\venv\Scripts\python.exe" -m unittest discover -s tests -t .
```

## Privacy

- With Gemma, audio and text go only from the phone to your PC.
- With Claude, the transcript text is sent to Anthropic. Audio and the speaker names you type are not.
- Meeting content is not logged. API keys and the certificate's private key stay on the PC, outside this repository.
- Tell everyone in the meeting before you record.

## Not done yet

Search and view by day, editing transcripts and notes, Google Drive upload, cloud backend, live translation, iOS.

## How it was built

Product direction, decisions and real-device testing by the project owner. Code written with [Claude Code](https://claude.com/claude-code), an AI coding agent.

## License

No license has been chosen for this project, so all rights are reserved. `app/LICENSE` is the MIT license of the Expo template the app started from.
