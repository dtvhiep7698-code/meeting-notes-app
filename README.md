# Meeting Notes

Record a meeting on an Android phone, get a transcript with speakers and timestamps, and turn it into structured notes. Transcripts are made on the phone itself, in English, and also in Vietnamese in the personal edition. There, your own Windows PC writes the notes. In the public edition a small AI model on the phone writes them.

> Status: work in progress (0.12.0). Tested mostly on an Android 12 emulator, partly on a real Android 12 phone. AI notes have not been tried on a real meeting yet.

## Features

- Records to the phone first, with no network needed
- Playback with a seek bar, rename, multi-select and delete
- Offline transcript with timestamps, made on the phone, without speaker labels. English, and in the personal edition also Vietnamese, detected per passage
- AI notes in English: summary, decisions and action items. Owners and deadlines that were not stated stay empty
- App language follows the phone: Vietnamese or English

## How it works

```text
Android phone                         Windows PC
record -> save on phone -> transcript
transcript text ----------Wi-Fi/HTTPS--> Gemma 4 E4B (or Claude API) -> notes
```

| Folder | Contents |
|---|---|
| `app/` | Android app: Expo, React Native, TypeScript |
| `pc/` | Meeting Notes PC: Python 3.12, faster-whisper, llama.cpp |
| `backend/` | Empty, reserved for the cloud version |
| `docs/` | Architecture, decision records (ADR), test results (Vietnamese) |

## Two editions

| Edition | What it adds to the offline transcript |
|---|---|
| `personal` | Vietnamese speech, and AI notes written on your own PC. No ads |
| `public` (Red Memo Note) | Free prototype. AI notes written on the phone after a one-time 1.05 GB download. No account, server, payments or ads |

AI notes on the phone need Android 11, a 64-bit processor, 4 GB of RAM and about 2 GB of free storage. The app checks this before it downloads anything. The limits are in `app/src/summary/model.ts`. Phones below them still record and make transcripts.

## Set up the PC app

Requirements: [uv](https://docs.astral.sh/uv/), Windows 10 version 1903 or later on an x64 processor, 16 GB RAM and 10 GB of free disk space. `setup.ps1` checks the PC first and downloads nothing if it falls short. The limits are in `pc/minimum-specs.json`. An NVIDIA card is optional but faster. Developed on an RTX 2060 (6 GB) with 16 GB RAM; other hardware is untested.

1. Install the Python packages, the speech models and a local certificate:

   ```powershell
   powershell -ExecutionPolicy Bypass -File pc\setup.ps1
   ```

2. For Gemma notes, install [LM Studio](https://lmstudio.ai) and download `gemma-4-E4B-it` (Q4_K_M) and its CUDA runtime. LM Studio only provides the files and does not need to be open. If a model is loaded there, Meeting Notes PC waits until it is idle, unloads it, writes the notes, and loads it again. Other apps that use LM Studio answer slowly or not at all meanwhile.
3. Open `pc\MeetingNotesPC.vbs`, press **Pair a phone**, and enter the code on the phone within two minutes.

Claude is optional. Choose it in Meeting Notes PC and paste your own API key there.

## Build the Android app

Run `pc\setup.ps1` first. It creates `app/certs/pc-ca.pem`, which ties a personal APK to that one PC. You also need Node.js, JDK 17 and the Android SDK. In a Linux shell:

```bash
cd app
npm ci
export EXPO_PUBLIC_EDITION=personal   # or public
npm run speech-model                  # about 260 MB, needs JAVA_HOME
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

Gradle signs these builds with the public React Native debug key. Sign them again with your own key before installing them, with `JAVA_HOME` and `ANDROID_HOME` set:

```powershell
powershell -ExecutionPolicy Bypass -File app\scripts\sign-apk.ps1 -Apk <path to the APK> -DebugKeystore app\android\app\debug.keystore
```

The first run creates the key in `%USERPROFILE%\.meeting-notes-signing`. Back that folder up: without it, installed apps cannot be updated. On Android 9 and later the signed APK updates a debug-signed install and keeps its recordings. Older versions still check the debug key.

## Tests

```powershell
cd app; npm ci; npm run typecheck; npm test
```

```powershell
cd pc; & "$HOME\.meeting-notes-pc\venv\Scripts\python.exe" -m unittest discover -s tests -t .
```

## Privacy

- Audio stays on the phone. With Gemma, the transcript text goes only from the phone to your PC.
- With Claude, the transcript text is sent to Anthropic. Audio and the speaker names you type are not.
- In the public edition, transcripts and notes stay on the phone too. The app connects only to download the AI model from Hugging Face, when you ask for it. The optional support button, hidden until a link is set, opens a Ko-fi page in your browser.
- Meeting content is not logged. API keys and the certificate's private key stay on the PC, outside this repository.
- Tell everyone in the meeting before you record.

## Not done yet

Search and view by day, editing transcripts and notes, Google Drive upload, cloud backend, speaker labels, sign-in and payments for the public edition, live translation, iOS.

## How it was built

Product direction, decisions and real-device testing by the project owner. Code written with [Claude Code](https://claude.com/claude-code), an AI coding agent.

## License

No license has been chosen for this project, so all rights are reserved. `app/LICENSE` is the MIT license of the Expo template the app started from. The AI notes model is LFM3 1.7B by Liquid AI, under the LFM Open License 1.0, which is shown in the app.
