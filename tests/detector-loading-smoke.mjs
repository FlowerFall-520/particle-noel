import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
  args: ["--enable-webgl", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
await page.goto("http://localhost:4173/", { waitUntil: "networkidle" });
await page.waitForFunction(
  () => document.getElementById("intro")?.classList.contains("is-hidden"),
  null,
  { timeout: 12000 }
);

const detectorPromise = page.evaluate(() => window.christmasTree.ensureHands());
await page.waitForTimeout(150);
const before = await page.evaluate(() => ({
  rotation: window.christmasTree.scene.world.rotation.y,
  loading: window.christmasTree.scene.modelLoading,
  stage: window.christmasTree.getDebugState().detectorStage,
}));
await page.waitForTimeout(600);
const after = await page.evaluate(() => ({
  rotation: window.christmasTree.scene.world.rotation.y,
  loading: window.christmasTree.scene.modelLoading,
  stage: window.christmasTree.getDebugState().detectorStage,
}));

assert.notEqual(
  after.rotation,
  before.rotation,
  `scene animation stopped while detector initialized (${before.stage} -> ${after.stage})`
);
await detectorPromise;
await browser.close();
console.log("Detector loading keeps the scene animated.");
