self.window = self;
self.document = self.document || {
  createElement(tagName) {
    if (String(tagName).toLowerCase() === "canvas") {
      const canvas = new OffscreenCanvas(1, 1);
      canvas.style = {};
      return canvas;
    }
    return { style: {} };
  },
  createElementNS(_namespace, tagName) {
    return self.document.createElement(tagName);
  },
};
self.exports = {};
self.module = { exports: self.exports };
importScripts(new URL("../vendor/mediapipe-tasks-0.10.3/vision_bundle_cjs.js", self.location.href).href);
const TaskFilesetResolver = self.exports.FilesetResolver || self.FilesetResolver;
const TaskHandLandmarker = self.exports.HandLandmarker || self.HandLandmarker;

let detector = null;
let lastTimestamp = 0;

async function gzipBlobUrl(url, type) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Compressed asset failed: ${response.status}`);
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    const buffer = await new Response(stream).arrayBuffer();
    return URL.createObjectURL(new Blob([buffer], { type }));
  } finally {
    clearTimeout(timeoutId);
  }
}

async function createDetector(fileset, modelPath, delegate) {
  return TaskHandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: modelPath, delegate },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.42,
    minHandPresenceConfidence: 0.42,
    minTrackingConfidence: 0.35,
  });
}

self.onmessage = async (event) => {
  const message = event.data || {};

  if (message.type === "init") {
    try {
      let fileset;
      let modelPath = message.modelPath;

      if (
        message.wasmGzip &&
        message.modelGzip &&
        typeof DecompressionStream === "function"
      ) {
        try {
          const [wasmBinaryPath, compressedModelPath] = await Promise.all([
            gzipBlobUrl(message.wasmGzip, "application/wasm"),
            gzipBlobUrl(message.modelGzip, "application/octet-stream"),
          ]);
          fileset = {
            wasmLoaderPath: message.wasmLoaderPath,
            wasmBinaryPath,
          };
          modelPath = compressedModelPath;
        } catch (error) {
          self.postMessage({
            type: "status",
            message: "压缩模型读取失败，切换官方模型源",
          });
        }
      }

      if (!fileset) {
        fileset = await TaskFilesetResolver.forVisionTasks(
          message.fallbackWasmBase || message.wasmBase
        );
        modelPath = message.fallbackModelPath || message.modelPath;
      }

      let delegate = message.delegate || "CPU";

      try {
        detector = await createDetector(fileset, modelPath, delegate);
      } catch (error) {
        if (delegate !== "GPU") throw error;
        delegate = "CPU";
        detector = await createDetector(fileset, modelPath, delegate);
      }

      self.postMessage({ type: "ready", delegate });
    } catch (error) {
      self.postMessage({
        type: "initError",
        message: error?.message || String(error),
      });
    }
    return;
  }

  if (message.type === "frame") {
    const bitmap = message.bitmap;
    if (!detector || !bitmap) {
      bitmap?.close?.();
      return;
    }

    try {
      const timestamp = Math.max(performance.now(), lastTimestamp + 1);
      lastTimestamp = timestamp;
      const started = performance.now();
      const result = detector.detectForVideo(bitmap, timestamp);
      const inferenceMs = performance.now() - started;
      bitmap.close();
      self.postMessage({
        type: "result",
        landmarks: result.landmarks || [],
        inferenceMs,
        timestamp,
      });
    } catch (error) {
      bitmap.close?.();
      self.postMessage({
        type: "frameError",
        message: error?.message || String(error),
      });
    }
  }
};








