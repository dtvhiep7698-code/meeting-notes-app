import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const releases = "https://github.com/k2-fsa/sherpa-onnx/releases/download";
const modelName = "sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8";
const vietnameseName = "sherpa-onnx-zipformer-vi-int8-2025-04-20";
const android = fileURLToPath(new URL("../modules/phone-transcriber/android/", import.meta.url));
const assets = join(android, "src/main/assets/speech");
const vietnamese = join(android, "src/personal/assets/speech-vi");
const outputs = [
  [join(android, "libs/sherpa-onnx.jar"), "9a265f3a7f9e3c28aaa2f7922f4725d33b4b0b7e72f565851b841e0333dfd4b3"],
  [join(assets, "silero_vad.onnx"), "9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6"],
  [join(assets, "model.int8.onnx"), "9177a9146cf32ee0cc8152276ef95116f312018d316be37ccf57f7efea81fc1a"],
  [join(assets, "tokens.txt"), "450e56bd2f036fe5b6aa821865838cc5aa9d8b0106134ce9a9ba0664abe6cd10"],
  [join(vietnamese, "encoder.int8.onnx"), "b3abdef7a660fea7faf5e076b3c7613b0fc98406707103784d018189bb522124"],
  [join(vietnamese, "decoder.onnx"), "d1d27cca84c824a8acf5ce6edf0f2c0880cfe295d2e69b95134de1707e1d9998"],
  [join(vietnamese, "joiner.int8.onnx"), "38ec49e1c18e4feb0cad4de13e25c83a866cf56f4a66f22e8ff579d591a69a46"],
  [join(vietnamese, "tokens.txt"), "f536d03c2e95ebd2930cf0abec88e823bd17d3c1933da7ae6a82db3b80605e15"],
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
    download(`asr-models/${vietnameseName}.tar.bz2`, "vietnamese.tar.bz2"),
  ]);
  if (sha256(aar) !== aarHash) throw new Error("The speech library does not match its checksum");
  const tar = process.platform === "win32" ? join(process.env.SystemRoot, "System32/tar.exe") : "tar";
  execFileSync(tar, ["-xf", "model.tar.bz2"], { cwd: work });
  execFileSync(tar, ["-xf", "vietnamese.tar.bz2"], { cwd: work });
  execFileSync(join(process.env.JAVA_HOME, "bin/jar"), ["xf", "library.aar"], { cwd: work });

  mkdirSync(assets, { recursive: true });
  mkdirSync(vietnamese, { recursive: true });
  cpSync(join(work, "classes.jar"), outputs[0][0]);
  cpSync(join(work, "silero_vad.onnx"), outputs[1][0]);
  cpSync(join(work, modelName, "model.int8.onnx"), outputs[2][0]);
  cpSync(join(work, modelName, "tokens.txt"), outputs[3][0]);
  cpSync(join(work, vietnameseName, "encoder-epoch-12-avg-8.int8.onnx"), outputs[4][0]);
  cpSync(join(work, vietnameseName, "decoder-epoch-12-avg-8.onnx"), outputs[5][0]);
  cpSync(join(work, vietnameseName, "joiner-epoch-12-avg-8.int8.onnx"), outputs[6][0]);
  cpSync(join(work, vietnameseName, "tokens.txt"), outputs[7][0]);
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
