import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const executablePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    "--enable-webgl",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});

const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));

await page.goto("http://localhost:4173/", { waitUntil: "networkidle" });
await page.waitForFunction(
  () => document.getElementById("intro")?.classList.contains("is-hidden"),
  null,
  { timeout: 12000 }
);

assert.equal(
  await page.evaluate(() => typeof window.Vision?.HandLandmarker),
  "function"
);

const mediaPipeReady = await page.evaluate(async () => {
  const detector = await window.christmasTree.ensureHands();
  return typeof detector.detectForVideo === "function";
});
assert.equal(mediaPipeReady, true);

await page.locator("#cameraToggle").click();
await page.waitForFunction(
  () => document.getElementById("cameraStatus")?.textContent.includes("识别中"),
  null,
  { timeout: 15000 }
);
await page.waitForFunction(
  () => window.christmasTree.getDebugState().inferenceCount > 0,
  null,
  { timeout: 25000 }
);

const cameraState = await page.evaluate(() => {
  const video = document.getElementById("cameraVideo");
  return {
    hasStream: Boolean(video.srcObject),
    tracks: video.srcObject?.getVideoTracks().length || 0,
    toggle: document.getElementById("cameraToggle").getAttribute("aria-checked"),
    debug: window.christmasTree.getDebugState(),
  };
});

assert.equal(cameraState.hasStream, true);
assert.ok(cameraState.tracks >= 1);
assert.equal(cameraState.toggle, "true");
assert.equal(cameraState.debug.detectorMode, "worker"); 
assert.ok(["CPU", "GPU"].includes(cameraState.debug.delegate));
assert.ok(cameraState.debug.inferenceMs > 0);
assert.ok(cameraState.debug.video.width <= 640);
assert.deepEqual(pageErrors, [], `page errors:\n${pageErrors.join("\n")}`);

await page.screenshot({ path: "artifacts/browser-camera.png" });
await browser.close();
console.log("Camera and MediaPipe smoke checks passed.");

