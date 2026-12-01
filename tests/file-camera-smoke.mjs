import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const executablePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--enable-webgl", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});

const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
const pageErrors = [];
const consoleErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});

await page.goto(pathToFileURL(resolve("index.html")).href, { waitUntil: "load" });
await page.waitForFunction(() => window.christmasTree?.ensureHands, null, {
  timeout: 12000,
});

const mediaPipeReady = await page.evaluate(async () => {
  const detector = await window.christmasTree.ensureHands();
  return typeof detector.detectForVideo === "function";
});

await browser.close();

assert.equal(mediaPipeReady, true);
assert.deepEqual(pageErrors, [], `page errors:\n${pageErrors.join("\n")}`);
assert.deepEqual(
  consoleErrors.filter((message) => !message.includes("GL Driver Message")),
  [],
  `file protocol console errors:\n${consoleErrors.join("\n")}`
);
console.log("File protocol MediaPipe checks passed.");
