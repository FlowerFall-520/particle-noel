/* global Vision */
importScripts(new URL("../vendor/mediapipe-tasks/vision_bundle.js", self.location.href).href);

let detector = null;
let lastTimestamp = 0;

async function createDetector(fileset, modelPath, delegate) {
  return Vision.HandLandmarker.createFromOptions(fileset, {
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
      const fileset = await Vision.FilesetResolver.forVisionTasks(message.wasmBase);
      let delegate = message.delegate || "CPU";

      try {
        detector = await createDetector(fileset, message.modelPath, delegate);
      } catch (error) {
        if (delegate !== "GPU") throw error;
        delegate = "CPU";
        detector = await createDetector(fileset, message.modelPath, delegate);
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
