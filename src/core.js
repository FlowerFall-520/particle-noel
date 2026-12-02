(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.ChristmasCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const distance = (a, b) => {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  };

  function makeLandmarks({ fingers = 5 } = {}) {
    const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const wrist = { x: 0.5, y: 0.9, z: 0 };
    landmarks[0] = wrist;

    const fingersSpec = [
      { mcp: 5, x: 0.38 },
      { mcp: 9, x: 0.5 },
      { mcp: 13, x: 0.62 },
      { mcp: 17, x: 0.74 },
    ];

    fingersSpec.forEach((finger, index) => {
      const baseY = 0.6;
      landmarks[finger.mcp] = { x: finger.x, y: baseY, z: 0 };
      landmarks[finger.mcp + 1] = { x: finger.x, y: 0.57, z: 0 };
      landmarks[finger.mcp + 2] = { x: finger.x, y: 0.5, z: 0 };
      landmarks[finger.mcp + 3] = {
        x: finger.x,
        y: index < fingers ? 0.37 : 0.72,
        z: 0,
      };
    });

    landmarks[1] = { x: 0.43, y: 0.8, z: 0 };
    landmarks[2] = { x: 0.31, y: 0.74, z: 0 };
    landmarks[3] = { x: 0.24, y: 0.68, z: 0 };
    landmarks[4] =
      fingers > 4
        ? { x: 0.18, y: 0.58, z: 0 }
        : { x: 0.4, y: 0.68, z: 0 };

    return landmarks;
  }

  function isFingerExtended(landmarks, mcp, extendedIndex) {
    const pip = landmarks[mcp + 1];
    const tip = landmarks[mcp + 3];
    return distance(landmarks[0], tip) > distance(landmarks[0], pip) * 1.08;
  }

  function classifyHand(landmarks) {
    if (!landmarks || landmarks.length < 21) {
      return {
        isOpen: false,
        isFist: false,
        isPinching: false,
        extendedCount: 0,
        extendedLongCount: 0,
        pinchRatio: 1,
        extensionRatio: 0,
        palmAngle: 0,
        palm: { x: 0.5, y: 0.5 },
      };
    }

    const wrist = landmarks[0];
    const middleMcp = landmarks[9];
    const handSize = Math.max(distance(wrist, middleMcp), 0.001);
    const longFingerMcps = [5, 9, 13, 17];
    const extended = longFingerMcps.map((mcp, index) =>
      isFingerExtended(landmarks, mcp, index)
    );
    const thumbExtended =
      distance(landmarks[4], landmarks[5]) >
      distance(landmarks[3], landmarks[5]) * 1.04;
    const extendedLongCount = extended.filter(Boolean).length;
    const extendedCount = extendedLongCount + (thumbExtended ? 1 : 0);

    const fingerTips = [8, 12, 16, 20];
    const averageTipDistance =
      fingerTips.reduce(
        (sum, index) => sum + distance(wrist, landmarks[index]),
        0
      ) / fingerTips.length;
    const extensionRatio = averageTipDistance / handSize;
    const pinchRatio = distance(landmarks[4], landmarks[8]) / handSize;

    const palm = {
      x:
        (wrist.x +
          landmarks[5].x +
          landmarks[9].x +
          landmarks[13].x +
          landmarks[17].x) /
        5,
      y:
        (wrist.y +
          landmarks[5].y +
          landmarks[9].y +
          landmarks[13].y +
          landmarks[17].y) /
        5,
    };

    const isFist = extensionRatio < 0.95 || extendedLongCount <= 2;
    const isPinching = !isFist && pinchRatio < 0.42;
    const openPalmCore =
      extended[1] &&
      extended[2] &&
      extendedLongCount >= 3 &&
      extensionRatio > 1.25 &&
      !isPinching;
    const handVectorX = middleMcp.x - wrist.x;
    const handVectorY = wrist.y - middleMcp.y;
    const palmAngle = Math.atan2(handVectorX, handVectorY);

    return {
      isOpen: openPalmCore,
      isFist: !isPinching && isFist,
      isPinching,
      extendedCount,
      extendedLongCount,
      pinchRatio,
      extensionRatio,
      palmAngle,
      palm,
    };
  }

  class GestureEngine {
    constructor({
      stableFrames = 1,
      pinchStableFrames = 2,
      fistHoldMs = 760,
      cooldownMs = 900,
    } = {}) {
      this.stableFrames = stableFrames;
      this.pinchStableFrames = pinchStableFrames;
      this.fistHoldMs = fistHoldMs;
      this.cooldownMs = cooldownMs;
      this.fistSince = null;
      this.openFrames = 0;
      this.fistFrames = 0;
      this.pinchFrames = 0;
      this.pinchActive = false;
      this.expanded = false;
      this.lastCollapseAt = -Infinity;
      this.lastMotionAt = null;
      this.lastPalm = null;
    }

    setExpanded(value) {
      this.expanded = Boolean(value);
      this.fistSince = null;
      this.fistFrames = 0;
    }

    resetMotion() {
      this.lastMotionAt = null;
      this.lastPalm = null;
    }

    update(landmarks, now) {
      if (!landmarks) {
        const wasPinching = this.pinchActive;
        this.fistSince = null;
        this.openFrames = 0;
        this.fistFrames = 0;
        this.pinchFrames = 0;
        this.pinchActive = false;
        this.resetMotion();

        if (wasPinching) {
          return {
            type: "pinchEnd",
            handPresent: false,
            pose: null,
            motion: { x: 0.5, y: 0.5, angle: 0, speed: 0, dx: 0, dy: 0 },
          };
        }

        return {
          type: "none",
          handPresent: false,
          pose: null,
          motion: { x: 0.5, y: 0.5, angle: 0, speed: 0, dx: 0, dy: 0 },
        };
      }

      const pose = classifyHand(landmarks);
      const dt = this.lastMotionAt === null ? 0 : Math.max(now - this.lastMotionAt, 1);
      const dx = this.lastPalm ? pose.palm.x - this.lastPalm.x : 0;
      const dy = this.lastPalm ? pose.palm.y - this.lastPalm.y : 0;
      const motion = {
        x: pose.palm.x,
        y: pose.palm.y,
        angle: pose.palmAngle,
        dx: dt ? dx / dt * 1000 : 0,
        dy: dt ? dy / dt * 1000 : 0,
        speed: dt ? Math.hypot(dx, dy) / dt * 1000 : 0,
      };
      this.lastMotionAt = now;
      this.lastPalm = { x: pose.palm.x, y: pose.palm.y };

      this.openFrames = pose.isOpen ? this.openFrames + 1 : 0;
      this.fistFrames = pose.isFist ? this.fistFrames + 1 : 0;
      this.pinchFrames = pose.isPinching ? this.pinchFrames + 1 : 0;
      pose.stableOpen = this.openFrames >= this.stableFrames;
      pose.stableFist = this.fistFrames >= this.stableFrames;
      pose.stablePinch = this.pinchFrames >= this.pinchStableFrames;

      if (pose.stablePinch && !this.pinchActive) {
        this.pinchActive = true;
        this.fistSince = null;
        this.openFrames = 0;
        return { type: "pinchStart", handPresent: true, pose, motion };
      }

      if (this.pinchActive && !pose.isPinching) {
        this.pinchActive = false;
        this.pinchFrames = 0;
        this.openFrames = 0;
        this.fistSince = null;
        return { type: "pinchEnd", handPresent: true, pose, motion };
      }

      if (this.pinchActive) {
        return { type: "presence", handPresent: true, pose, motion };
      }

      if (!this.expanded && pose.stableOpen) {
        this.expanded = true;
        this.fistSince = null;
        return { type: "spread", handPresent: true, pose, motion };
      }

      if (this.expanded && pose.stableFist) {
        if (this.fistSince === null) this.fistSince = now;
        const heldLongEnough = now - this.fistSince >= this.fistHoldMs;
        const cooledDown = now - this.lastCollapseAt >= this.cooldownMs;
        if (heldLongEnough && cooledDown) {
          this.expanded = false;
          this.lastCollapseAt = now;
          this.fistSince = null;
          this.fistFrames = 0;
          return { type: "collapse", handPresent: true, pose, motion };
        }
      } else if (pose.isOpen) {
        this.fistSince = null;
      }

      if (!pose.isFist) {
        this.fistSince = null;
      }

      return { type: "presence", handPresent: true, pose, motion };
    }
  }
  function cameraPreferenceScore(label) {
    const normalized = String(label || "").toLowerCase();
    let score = 0;

    if (
      /virtual|obs|vtube|webcast|manycam|snap camera|droidcam|epoccam|iriun|smart connect/.test(
        normalized
      )
    ) {
      score -= 200;
    }
    if (/integrated|built.?in|内置|facetime/.test(normalized)) score += 160;
    if (/usb|hd camera|webcam|front camera|rear camera/.test(normalized)) score += 110;
    if (/camera|摄像头|相机/.test(normalized)) score += 20;

    return score;
  }

  function choosePreferredCamera(devices, savedDeviceId = null) {
    const cameras = (devices || []).filter(
      (device) => device.kind === "videoinput" && device.deviceId
    );
    if (!cameras.length) return null;

    if (savedDeviceId) {
      const saved = cameras.find((camera) => camera.deviceId === savedDeviceId);
      if (saved && cameraPreferenceScore(saved.label) > 0) return saved.deviceId;
    }

    return cameras
      .map((camera, index) => ({
        id: camera.deviceId,
        index,
        score: cameraPreferenceScore(camera.label),
      }))
      .sort((a, b) => b.score - a.score || a.index - b.index)[0].id;
  }

  function chooseInferenceDelegate(rendererInfo = "", isMobileDevice = false) {
    const info = String(rendererInfo || "").trim();
    if (/swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(info)) {
      return "CPU";
    }
    if (!info || /unknown/i.test(info)) {
      return isMobileDevice ? "GPU" : "CPU";
    }
    return "GPU";
  }

  function shouldRetainHandPresence(now, lastSeenAt, graceMs = 650) {
    return lastSeenAt > 0 && now - lastSeenAt <= graceMs;
  }

  function describeCameraError(error, deviceKind = "desktop", context = {}) {
    const name = error && error.name ? error.name : "UnknownError";
    const secureContext = context.secureContext !== false;
    const isMobile = deviceKind === "mobile";

    if (!secureContext || name === "SecurityError") {
      return {
        code: "insecure",
        title: "当前打开方式无法调用摄像头",
        instructions:
          "请通过 HTTPS 或 localhost 打开页面。电脑可双击“启动圣诞树.cmd”，手机和平板需部署到 HTTPS 网站。",
        canRetry: false,
        fallback: "pointer",
      };
    }

    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return {
        code: "denied",
        title: "摄像头权限未开启",
        instructions: isMobile
          ? "点击地址栏的网站设置，将“相机”改为允许，然后点“重新检查权限”。"
          : "点击地址栏左侧的网站图标，在“网站设置”中允许摄像头，然后点“重新检查权限”。",
        canRetry: true,
        fallback: "pointer",
      };
    }

    if (
      name === "NotFoundError" ||
      name === "DevicesNotFoundError" ||
      name === "OverconstrainedError"
    ) {
      return {
        code: "missing",
        title: "没有找到可用摄像头",
        instructions:
          "请检查设备相机是否被遮挡或禁用。你仍可用鼠标、触控或演示手势体验完整交互。",
        canRetry: true,
        fallback: "pointer",
      };
    }

    if (name === "NotReadableError" || name === "TrackStartError") {
      return {
        code: "busy",
        title: "摄像头正被其他程序占用",
        instructions:
          "请关闭正在使用摄像头的应用，再点“重新检查权限”；也可先使用鼠标或触控手势。",
        canRetry: true,
        fallback: "pointer",
      };
    }

    return {
      code: "unknown",
      title: "摄像头启动失败",
      instructions:
        "请检查浏览器版本与系统摄像头设置后重试。动画和鼠标、触控交互仍可正常使用。",
      canRetry: true,
      fallback: "pointer",
    };
  }

  return {
    classifyHand,
    makeLandmarks,
    GestureEngine,
    describeCameraError,
    choosePreferredCamera,
    chooseInferenceDelegate,
    shouldRetainHandPresence,
  };
});



