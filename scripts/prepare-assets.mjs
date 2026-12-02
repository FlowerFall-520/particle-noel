import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";

const sourceRoot = resolve("node_modules/@mediapipe/tasks-vision");
const modelRoot = resolve("vendor/mediapipe-tasks");
const workerRoot = resolve("vendor/mediapipe-tasks-0.10.3");
const workerWasmRoot = resolve(workerRoot, "wasm");
const modelPath = resolve(modelRoot, "hand_landmarker.task");
const modelUrl =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

mkdirSync(modelRoot, { recursive: true });
mkdirSync(workerWasmRoot, { recursive: true });

const workerFiles = [
  ["vision_bundle.cjs", resolve(workerRoot, "vision_bundle_cjs.js")],
  ["wasm/vision_wasm_internal.js", resolve(workerWasmRoot, "vision_wasm_internal.js")],
  ["wasm/vision_wasm_internal.wasm", resolve(workerWasmRoot, "vision_wasm_internal.wasm")],
];

for (const [source, destination] of workerFiles) {
  copyFileSync(resolve(sourceRoot, source), destination);
}

writeFileSync(
  resolve(workerWasmRoot, "vision_wasm_internal.wasm.gz"),
  gzipSync(readFileSync(resolve(workerWasmRoot, "vision_wasm_internal.wasm")), {
    level: 9,
  })
);

if (!existsSync(modelPath)) {
  try {
    const response = await fetch(modelUrl);
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    writeFileSync(modelPath, Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.warn(`Could not download the local MediaPipe model: ${error.message}`);
    console.warn("GitHub Pages and localhost modes will still work.");
  }
}

if (existsSync(modelPath)) {
  writeFileSync(
    resolve(modelRoot, "hand_landmarker.task.gz"),
    gzipSync(readFileSync(modelPath), { level: 9 })
  );
  execFileSync(
    process.execPath,
    [resolve("scripts/build-mediapipe-tasks-assets.mjs")],
    { stdio: "inherit" }
  );
}

console.log("MediaPipe runtime assets are ready.");
