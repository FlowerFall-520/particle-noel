import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const executablePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--enable-webgl", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));

await page.goto("http://localhost:4173/", { waitUntil: "networkidle" });
await page.waitForFunction(
  () => document.getElementById("intro")?.classList.contains("is-hidden"),
  null,
  { timeout: 12000 }
);
await page.waitForTimeout(2200);

assert.equal(await page.locator("#stage canvas").count(), 1, "the WebGL canvas should exist");
assert.equal(
  await page.evaluate(() => Boolean(window.christmasTree?.scene?.renderer)),
  true,
  "the particle scene should be exposed"
);
assert.ok(
  (await page.evaluate(() => window.christmasTree.scene.treeGroup.children.length)) >= 5,
  "tree decorations should create multiple particle layers"
);
assert.deepEqual(
  await page.evaluate(() => ({
    middle: window.christmasTree.scene.controls.mouseButtons.MIDDLE,
    rotate: window.THREE.MOUSE.ROTATE,
    zoom: window.christmasTree.scene.controls.enableZoom,
  })),
  { middle: 0, rotate: 0, zoom: true }
);

const rotationBefore = await page.evaluate(() => window.christmasTree.scene.world.rotation.y);
await page.waitForTimeout(650);
const rotationAfter = await page.evaluate(() => window.christmasTree.scene.world.rotation.y);
assert.notEqual(rotationAfter, rotationBefore, "the scene should rotate automatically");

assert.equal(
  await page.evaluate(() => typeof window.christmasTree.scene.setSpread),
  "function",
  "the scene should expose smooth persistent spread control"
);
await page.evaluate(() => window.christmasTree.scene.setSpread(true));
await page.waitForTimeout(180);
const spreadEarly = await page.evaluate(() => window.christmasTree.scene.spread);
await page.waitForTimeout(520);
const spreadMid = await page.evaluate(() => window.christmasTree.scene.spread);
await page.waitForTimeout(1700);
const spreadSettled = await page.evaluate(() => window.christmasTree.scene.spread);
assert.ok(spreadEarly > 0 && spreadEarly < 0.35, "spread should start gradually");
assert.ok(spreadMid > spreadEarly, "spread should ease forward");
assert.ok(spreadSettled > 0.94, "spread should settle fully open");
await page.waitForTimeout(900);
assert.ok(
  (await page.evaluate(() => window.christmasTree.scene.spread)) > 0.94,
  "spread should remain open instead of collapsing automatically"
);
await page.evaluate(() => window.christmasTree.scene.setSpread(false));
await page.waitForTimeout(1800);
assert.ok(
  (await page.evaluate(() => window.christmasTree.scene.spread)) < 0.12,
  "spread should collapse only when requested"
);
await page.locator("#burstButton").click();
await page.waitForTimeout(120);
assert.equal(await page.locator("#burstLabel").innerText(), "收拢星尘");
assert.equal(
  await page.locator("body").evaluate((body) => body.classList.contains("is-spread")),
  true
);
await page.locator("#burstButton").click();
await page.waitForTimeout(120);
assert.equal(await page.locator("#burstLabel").innerText(), "张开手掌");

await page.locator("#cameraToggle").click();
await page.waitForSelector("#cameraError:not([hidden])", { timeout: 10000 });
assert.match(await page.locator("#cameraErrorTitle").innerText(), /摄像头|权限/);
assert.match(await page.locator("#cameraStatus").innerText(), /触控|不可用|权限/);

await page.screenshot({ path: "artifacts/browser-desktop.png" });

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await mobile.goto("http://localhost:4173/", { waitUntil: "networkidle" });
await mobile.waitForFunction(
  () => document.getElementById("intro")?.classList.contains("is-hidden"),
  null,
  { timeout: 12000 }
);
await mobile.waitForTimeout(1200);
assert.equal(await mobile.locator("#cameraToggle").isVisible(), true);
assert.ok((await mobile.locator("#stage canvas").boundingBox()).height > 400);
await mobile.screenshot({ path: "artifacts/browser-mobile.png" });

await browser.close();

assert.deepEqual(consoleErrors, [], `browser console errors:\n${consoleErrors.join("\n")}`);
console.log("Browser smoke checks passed.");
