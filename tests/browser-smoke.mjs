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
assert.ok(spreadEarly > 0 && spreadEarly < 0.6, "spread should start gradually");
assert.ok(spreadMid > spreadEarly, "spread should ease forward");
assert.ok(spreadSettled > 0.94, "spread should settle fully open");
await page.waitForTimeout(900);
assert.ok(
  (await page.evaluate(() => window.christmasTree.scene.spread)) > 0.94,
  "spread should remain open instead of collapsing automatically"
);
const giftCount = await page.evaluate(() => window.christmasTree.scene.giftCount);
assert.equal(giftCount, 16, "the fixed gift count should be 16 on every device");
assert.equal(
  await page.evaluate(
    () => window.christmasTree.scene.photoCards.length === window.christmasTree.scene.giftCount
  ),
  true,
  "photo card count should equal the fixed gift count"
);
assert.equal(
  await page.evaluate(() =>
    typeof window.christmasTree.scene.selectPhotoAtHand === "function" &&
    typeof window.christmasTree.scene.releasePhoto === "function" &&
    typeof window.christmasTree.scene.setHandSteer === "function" &&
    typeof window.christmasTree.scene.setCustomPhoto === "function" &&
    typeof window.christmasTree.scene.setCustomPhotos === "function" &&
    typeof window.christmasTree.scene.hoverPhotoAtHand === "function"
  ),
  true,
  "photo card scene controls should be exposed"
);

const selectedPhoto = await page.evaluate(() => {
  const scene = window.christmasTree.scene;
  return scene.selectPhotoAtHand(0.5, 0.5);
});
assert.ok(selectedPhoto >= 0, "palm pinch should select a photo card");
assert.ok(
  await page.evaluate(() => window.christmasTree.scene.selectedPhoto !== null),
  "selected photo should be held for enlargement"
);
await page.evaluate(() => window.christmasTree.scene.releasePhoto());
assert.equal(
  await page.evaluate(() => window.christmasTree.scene.selectedPhoto),
  null,
  "released photo should return to the orbit"
);

await page.evaluate(() =>
  window.christmasTree.scene.setHandSteer({ x: 0.8, y: -0.25, angle: 0.55, speed: 0.7 })
);
await page.waitForTimeout(450);
const steer = await page.evaluate(() => window.christmasTree.scene.handSteer.current);
assert.ok(steer.x > 0.5, "palm motion should steer the orbit");
assert.ok(Math.abs(steer.y + 0.2) < 0.15, "vertical palm motion should tilt the orbit");

const customPhotoLoaded = await page.evaluate(async () => {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const context = canvas.getContext("2d");
  context.fillStyle = "#d6a74d";
  context.fillRect(0, 0, 8, 8);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const file = new File([blob], "custom-photo.png", { type: "image/png" });
  await window.christmasTree.scene.setCustomPhoto(file);
  return window.christmasTree.scene.customPhotoLoaded;
});
assert.equal(customPhotoLoaded, true, "one fixed card should accept a custom local photo");
assert.equal(await page.locator("#photoUpload").count(), 1, "custom photo input should exist");
assert.equal(await page.locator("#palmCursor").count(), 1, "palm direction cursor should exist");
const uiPhotoBuffer = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
await page.locator("#photoUpload").setInputFiles([
  { name: "ui-photo-1.png", mimeType: "image/png", buffer: uiPhotoBuffer },
  { name: "ui-photo-2.png", mimeType: "image/png", buffer: uiPhotoBuffer },
]);
await page.waitForFunction(
  () => window.christmasTree.scene.customPhotoCount === 2,
  null,
  { timeout: 5000 }
);
await page.evaluate(() => window.christmasTree.collapse());
await page.waitForTimeout(1800);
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







