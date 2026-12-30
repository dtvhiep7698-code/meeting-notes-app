import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const releases = "https://github.com/k2-fsa/sherpa-onnx/releases/download";
const modelName = "sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8";
const android = fileURLToPath(new URL("../modules/phone-transcriber/android/", import.meta.url));
const assets = join(android, "src/main/assets/speech");
const outputs = [
  [join(android, "libs/sherpa-onnx.jar"), "9a265f3a7f9e3c28aaa2f7922f4725d33b4b0b7e72f565851b841e0333dfd4b3"],
  [join(assets, "silero_vad.onnx"), "9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6"],
  [join(assets, "model.int8.onnx"), "9177a9146cf32ee0cc8152276ef95116f312018d316be37ccf57f7efea81fc1a"],
  [join(assets, "tokens.txt"), "450e56bd2f036fe5b6aa821865838cc5aa9d8b0106134ce9a9ba0664abe6cd10"],
];
const aarHash = "1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc";

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const isReady = ([path, hash]) => existsSync(path) && sha256(readFileSync(path)) === hash;

if (outputs.every(isReady) && existsSync(join(android, "src/main/jniLibs/arm64-v8a/libsherpa-onnx-jni.so"))) {
  console.log("Speech model is ready.");
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), "speech-"));

async function download(path, fileName) {
  console.log(`Downloading ${fileName}`);
  const response = await fetch(`${releases}/${path}`);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  writeFileSync(join(work, fileName), data);
  return data;
}

try {
  const [aar] = await Promise.all([
    download("v2.0.4/sherpa-onnx-2.0.4.aar", "library.aar"),
    download("asr-models/silero_vad.onnx", "silero_vad.onnx"),
    download(`asr-models/${modelName}.tar.bz2`, "model.tar.bz2"),
  ]);
  if (sha256(aar) !== aarHash) throw new Error("The speech library does not match its checksum");
  const tar = process.platform === "win32" ? join(process.env.SystemRoot, "System32/tar.exe") : "tar";
  execFileSync(tar, ["-xf", "model.tar.bz2"], { cwd: work });
  execFileSync(join(process.env.JAVA_HOME, "bin/jar"), ["xf", "library.aar"], { cwd: work });

  mkdirSync(assets, { recursive: true });
  cpSync(join(work, "classes.jar"), outputs[0][0]);
  cpSync(join(work, "silero_vad.onnx"), outputs[1][0]);
  cpSync(join(work, modelName, "model.int8.onnx"), outputs[2][0]);
  cpSync(join(work, modelName, "tokens.txt"), outputs[3][0]);
  for (const abi of readdirSync(join(work, "jni"))) {
    for (const library of ["libonnxruntime.so", "libsherpa-onnx-jni.so"]) {
      cpSync(join(work, "jni", abi, library), join(android, "src/main/jniLibs", abi, library));
    }
  }
  const wrong = outputs.find((output) => !isReady(output));
  if (wrong) throw new Error(`${wrong[0]} does not match its checksum`);
  console.log("Speech model is ready.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
