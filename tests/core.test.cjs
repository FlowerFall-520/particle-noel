const test = require("node:test");
const assert = require("node:assert/strict");
const {
  describeCameraError,
  classifyHand,
  GestureEngine,
  makeLandmarks,
  choosePreferredCamera,
    chooseInferenceDelegate,
    shouldRetainHandPresence,
} = require("../src/core.js");

test("classifyHand recognizes a fist", () => {
  const landmarks = makeLandmarks({ fingers: 0 });
  const result = classifyHand(landmarks);

  assert.equal(result.isFist, true);
  assert.equal(result.isOpen, false);
  assert.equal(result.extendedCount, 0);
});

test("classifyHand recognizes an open palm", () => {
  const landmarks = makeLandmarks({ fingers: 5 });
  const result = classifyHand(landmarks);

  assert.equal(result.isOpen, true);
  assert.equal(result.isFist, false);
  assert.equal(result.extendedCount, 5);
});

test("classifyHand does not treat a rock sign as an open palm", () => {
  const landmarks = makeLandmarks({ fingers: 5 });
  landmarks[12].y = 0.72;
  landmarks[16].y = 0.72;
  const result = classifyHand(landmarks);

  assert.equal(result.isOpen, false);
  assert.equal(result.isFist, true);
});

test("an open palm spreads immediately and only once", () => {
  const engine = new GestureEngine();
  const palm = makeLandmarks({ fingers: 5 });

  assert.equal(engine.update(palm, 100).type, "spread");
  assert.equal(engine.update(palm, 180).type, "presence");
  assert.equal(engine.update(palm, 260).type, "presence");
  assert.equal(engine.update(palm, 1400).type, "presence");
});

test("a held fist collapses an already spread scene", () => {
  const engine = new GestureEngine();
  const palm = makeLandmarks({ fingers: 5 });
  const fist = makeLandmarks({ fingers: 0 });

  assert.equal(engine.update(palm, 100).type, "spread");
  assert.equal(engine.update(palm, 180).type, "presence");
  assert.equal(engine.update(fist, 300).type, "presence");
  assert.equal(engine.update(fist, 380).type, "presence");
  assert.equal(engine.update(fist, 1200).type, "collapse");
});

test("camera preference avoids virtual cameras", () => {
  const devices = [
    { deviceId: "virtual", kind: "videoinput", label: "WebcastMate VirtualCamera" },
    { deviceId: "physical", kind: "videoinput", label: "Integrated Camera (174f:246f)" },
    { deviceId: "phone", kind: "videoinput", label: "Smart Connect Camera" },
  ];

  assert.equal(choosePreferredCamera(devices), "physical");
});

test("camera preference keeps an explicitly saved physical camera", () => {
  const devices = [
    { deviceId: "a", kind: "videoinput", label: "Integrated Camera" },
    { deviceId: "b", kind: "videoinput", label: "USB Camera" },
  ];

  assert.equal(choosePreferredCamera(devices, "b"), "b");
});

test("software WebGL renderers use the faster CPU delegate", () => {
  assert.equal(
    chooseInferenceDelegate("ANGLE (Google, Vulkan 1.3.0, SwiftShader Device)"),
    "CPU"
  );
  assert.equal(chooseInferenceDelegate("ANGLE (Microsoft Basic Render Driver)"), "CPU");
});

test("hardware WebGL renderers use the GPU delegate", () => {
  assert.equal(
    chooseInferenceDelegate("ANGLE (NVIDIA GeForce RTX 4060 Direct3D11)"),
    "GPU"
  );
});

test("hand presence survives short tracker gaps", () => {
  assert.equal(shouldRetainHandPresence(1200, 900, 500), true);
  assert.equal(shouldRetainHandPresence(1600, 900, 500), false);
});

test("camera errors explain how the operator can recover", () => {
  const denied = describeCameraError({ name: "NotAllowedError" }, "desktop");
  const missing = describeCameraError({ name: "NotFoundError" }, "mobile");

  assert.equal(denied.code, "denied");
  assert.equal(denied.canRetry, true);
  assert.match(denied.instructions, /地址栏|网站设置/);
  assert.equal(missing.code, "missing");
  assert.equal(missing.fallback, "pointer");
  assert.match(missing.instructions, /相机|摄像/);
});

test("insecure context is reported before requesting a camera", () => {
  const result = describeCameraError(
    { name: "SecurityError" },
    "desktop",
    { secureContext: false }
  );

  assert.equal(result.code, "insecure");
  assert.match(result.instructions, /localhost|HTTPS/);
});
