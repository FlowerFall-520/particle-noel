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

function makePinchLandmarks(scale = 1) {
  const landmarks = makeLandmarks({ fingers: 5 });
  const indexTip = { ...landmarks[8] };
  landmarks[4] = indexTip;

  if (scale !== 1) {
    for (const landmark of landmarks) {
      landmark.x = 0.5 + (landmark.x - 0.5) * scale;
      landmark.y = 0.5 + (landmark.y - 0.5) * scale;
      landmark.z *= scale;
    }
  }
  return landmarks;
}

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

test("pinch uses normalized thumb-index distance", () => {
  const small = classifyHand(makePinchLandmarks(0.45));
  const large = classifyHand(makePinchLandmarks(1.35));

  assert.equal(small.isPinching, true);
  assert.equal(large.isPinching, true);
  assert.ok(small.pinchRatio < 0.05);
  assert.ok(Math.abs(small.pinchRatio - large.pinchRatio) < 0.0001);
  assert.equal(small.isOpen, false);
});

test("gesture engine emits pinch start and end once", () => {
  const engine = new GestureEngine();
  const pinch = makePinchLandmarks();
  const open = makeLandmarks({ fingers: 5 });

  assert.equal(engine.update(pinch, 100).type, "presence");
  assert.equal(engine.update(pinch, 180).type, "pinchStart");
  assert.equal(engine.update(pinch, 260).type, "presence");
  assert.equal(engine.update(open, 340).type, "pinchEnd");
  assert.equal(engine.update(open, 420).type, "spread");
});

test("gesture engine reports palm motion", () => {
  const engine = new GestureEngine();
  const start = makeLandmarks({ fingers: 5 });
  const moved = start.map((point) => ({ ...point, x: point.x + 0.08 }));

  const first = engine.update(start, 100);
  const second = engine.update(moved, 350);

  assert.ok(Number.isFinite(first.motion.angle));
  assert.ok(second.motion.x > first.motion.x + 0.07);
  assert.ok(second.motion.speed > 0.25);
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

test("unknown desktop renderer info uses CPU", () => {
  assert.equal(chooseInferenceDelegate("", false), "CPU");
  assert.equal(chooseInferenceDelegate("unknown", false), "CPU");
});

test("unknown mobile renderer info tries GPU first", () => {
  assert.equal(chooseInferenceDelegate("", true), "GPU");
  assert.equal(chooseInferenceDelegate("unknown", true), "GPU");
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


