import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const sourceDir = resolve("vendor/mediapipe-tasks");
const outputFile = resolve("vendor/mediapipe-tasks-assets.js");
const assetNames = [
  "hand_landmarker.task",
  "wasm/vision_wasm_internal.js",
  "wasm/vision_wasm_internal.wasm",
];

const assets = Object.fromEntries(
  assetNames.map((name) => [
    name,
    readFileSync(resolve(sourceDir, name)).toString("base64"),
  ])
);

const bundle = `(function (global) {
  "use strict";
  const assets = ${JSON.stringify(assets)};
  const mimeTypes = {
    ".task": "application/octet-stream",
    ".wasm": "application/wasm",
    ".js": "text/javascript"
  };
  function mimeFor(name) {
    const match = name.match(/\\.[^.]+$/);
    return mimeTypes[match ? match[0] : ""] || "application/octet-stream";
  }
  global.MediaPipeTasksAssetBundle = {
    names: Object.keys(assets),
    async createURLs() {
      const entries = await Promise.all(
        Object.entries(assets).map(async ([name, encoded]) => {
          const binary = atob(encoded);
          const bytes = new Uint8Array(binary.length);
          for (let index = 0; index < binary.length; index += 1) {
            bytes[index] = binary.charCodeAt(index);
          }
          return [name, URL.createObjectURL(new Blob([bytes], { type: mimeFor(name) }))];
        })
      );
      return Object.fromEntries(entries);
    }
  };
})(globalThis);
`;

writeFileSync(outputFile, bundle, "utf8");
console.log(
  `Wrote ${assetNames.length} HandLandmarker assets to ${outputFile} (${Buffer.byteLength(bundle)} bytes).`
);
