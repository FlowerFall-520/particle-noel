(function () {
  "use strict";

  const core = window.ChristmasCore;
  const elements = {
    cameraDock: document.getElementById("cameraDock"),
    cameraToggle: document.getElementById("cameraToggle"),
    cameraToggleText: document.getElementById("cameraToggleText"),
    cameraStatus: document.getElementById("cameraStatus"),
    cameraStatusDot: document.getElementById("cameraStatusDot"),
    cameraSelect: document.getElementById("cameraSelect"),
    cameraVideo: document.getElementById("cameraVideo"),
    cameraStateText: document.getElementById("cameraStateText"),
    handCanvas: document.getElementById("handCanvas"),
    videoPlaceholder: document.getElementById("videoPlaceholder"),
    videoShell: document.querySelector(".video-shell"),
    dockTitle: document.getElementById("dockTitle"),
    dockClose: document.getElementById("dockClose"),
    gesturePhase: document.getElementById("gesturePhase"),
    speedBar: document.getElementById("speedBar"),
    gestureHud: document.getElementById("gestureHud"),
    gestureHudLabel: document.getElementById("gestureHudLabel"),
    gestureHudValue: document.getElementById("gestureHudValue"),
    burstButton: document.getElementById("burstButton"),
    burstIcon: document.getElementById("burstIcon"),
    burstLabel: document.getElementById("burstLabel"),
    photoUpload: document.getElementById("photoUpload"),
    palmCursor: document.getElementById("palmCursor"),
    cameraError: document.getElementById("cameraError"),
    cameraErrorTitle: document.getElementById("cameraErrorTitle"),
    cameraErrorText: document.getElementById("cameraErrorText"),
    retryCamera: document.getElementById("retryCamera"),
    settingsHelp: document.getElementById("settingsHelp"),
    videoUpload: document.getElementById("videoUpload"),
    toast: document.getElementById("toast"),
    toastIcon: document.getElementById("toastIcon"),
    toastText: document.getElementById("toastText"),
  };

  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const state = {
    stream: null,
    hands: null,
    detectionRunning: false,
    detectionFrame: 0,
    lastVideoTime: -1,
    lastInferenceTimestamp: 0,
    inferenceMs: 0,
    inferenceCount: 0,
    detectorDelegate: null,
    detectorMode: "main",
    worker: null,
    workerReady: false,
    workerBusy: false,
    lastFrameDispatch: 0,
    videoSource: null,
    uploading: false,
    requesting: false,
    cameraHand: false,
    pointerPresence: false,
    pointerDownAt: 0,
    pointerPressureUntil: 0,
    lastHandSeenAt: 0,
    permissionStatus: null,
    toastTimer: 0,
    pointerId: null,
    currentDeviceId: null,
    preferredDeviceId: localStorage.getItem("particle-noel-camera") || "",
    spreadActive: false,
    frameCount: 0,
    lastDetectionAt: 0,
    lastPose: null,
    lastEventType: "none",
    detectorStage: "idle",
    pinchActive: false,
    gestureEventCount: 0,
  };

  let scene;
  try {
    scene = new window.ParticleTreeScene(document.getElementById("stage"));
  } catch (error) {
    console.error(error);
    document.getElementById("intro")?.classList.add("is-hidden");
    showToast("粒子场景加载失败，请通过本地服务器打开。", "!", 9000);
    return;
  }

  const gestureEngine = new core.GestureEngine();
  const detectionContext = elements.handCanvas.getContext("2d");
  let fileMediaPipeAssetUrlsPromise = null;
  let detectorLoadingPromise = null;
  const handConnections = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ];

  function showToast(message, icon = "✦", duration = 3200) {
    clearTimeout(state.toastTimer);
    elements.toastText.textContent = message;
    elements.toastIcon.textContent = icon;
    elements.toast.classList.add("show");
    state.toastTimer = setTimeout(() => {
      elements.toast.classList.remove("show");
    }, duration);
  }

  function setStatus(text, mode = "idle") {
    elements.cameraStatus.textContent = text;
    elements.cameraStatusDot.classList.toggle("live", mode === "live");
    elements.cameraStatusDot.classList.toggle("warning", mode === "warning");
  }

  function setCameraToggle(active, label, loading = false) {
    elements.cameraToggle.setAttribute("aria-checked", String(active));
    elements.cameraToggle.classList.toggle("is-loading", loading);
    elements.cameraToggle.disabled = loading;
    elements.cameraToggleText.textContent = label;
    elements.cameraToggle.setAttribute(
      "aria-label",
      active ? "关闭摄像头手势" : "开启摄像头手势"
    );
  }

  function setDockState(title, message) {
    elements.dockTitle.textContent = title;
    elements.cameraStateText.textContent = message;
  }

  function openDock() {
    elements.cameraDock.hidden = false;
  }

  function clearCameraError() {
    elements.cameraError.hidden = true;
  }

  function setGesturePhase(label) {
    elements.gesturePhase.textContent = label;
  }

  function refreshHandInput() {
    const pointerAlive = performance.now() < state.pointerPressureUntil;
    state.pointerPresence = pointerAlive;
    const active = state.cameraHand || state.pointerPresence;
    scene.setHand(active ? 1 : 0);
  }

  function setSpreadActive(active, source = "button") {
    const next = Boolean(active);
    if (state.spreadActive === next) return;

    state.spreadActive = next;
    if (!next) state.pinchActive = false;
    scene.setSpread(next);
    gestureEngine.setExpanded(next);
    document.body.classList.toggle("is-spread", next);
    elements.burstLabel.textContent = next ? "收拢星尘" : "张开手掌";
    elements.burstIcon.textContent = next ? "◌" : "✦";
    elements.burstButton.setAttribute(
      "aria-label",
      next ? "收拢所有粒子" : "展开所有粒子"
    );

    if (next) {
      scene.setHand(1);
      state.pointerPressureUntil = performance.now() + 1000;
      if (source === "camera") {
        showToast("手掌已识别 · 星尘展开并保持", "✧", 2600);
      } else if (source === "pointer") {
        showToast("触控感应 · 星尘展开并保持", "✧", 2300);
      } else {
        showToast("星尘正在优雅展开，并保持当前形态", "✧", 2600);
      }
    } else {
      if (source === "camera") {
        showToast("握拳已识别 · 星尘重新聚拢", "○", 2300);
      } else {
        showToast("星尘正在平滑聚拢", "○", 2100);
      }
    }
  }

  function toggleSpread(source = "button") {
    setSpreadActive(!state.spreadActive, source);
  }

  function showCameraError(error) {
    const kind = isMobile ? "mobile" : "desktop";
    const info = core.describeCameraError(error, kind, {
      secureContext: window.isSecureContext,
    });
    openDock();
    clearCameraError();
    elements.cameraError.hidden = false;
    elements.cameraErrorTitle.textContent = info.title;
    elements.cameraErrorText.textContent = info.instructions;
    elements.retryCamera.hidden = !info.canRetry;
    elements.videoPlaceholder.querySelector("span:last-child").textContent =
      info.code === "denied"
        ? "请在浏览器授权框中选择允许"
        : "可导入手势视频继续识别";
    setDockState(info.title, "鼠标与触控手势已自动就绪");
    setStatus("摄像头不可用 · 触控手势已启用", "warning");
    setCameraToggle(false, "开启手势");
    showToast(
      info.code === "denied"
        ? "摄像头未获授权；你仍可使用鼠标或触控手势。"
        : "已自动启用鼠标、触控与视频手势。",
      "!",
      5200
    );
  }

  function settingsInstructions() {
    const ua = navigator.userAgent;
    if (/Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua)) {
      return isMobile
        ? "打开“设置” > “Safari 浏览器” > “相机”，选择“询问”或“允许”，然后刷新本页并重新开启手势。"
        : "打开 Safari > “设置” > “网站” > “相机”，找到本页并改为“允许”。";
    }
    if (/Edg/i.test(ua)) {
      return "点击地址栏左侧的锁形或相机图标 > “网站权限” > “相机” > “允许”，然后重新检查权限。";
    }
    return isMobile
      ? "点击地址栏左侧的网站图标 > “权限” > “相机” > “允许”，然后重新检查权限。"
      : "点击地址栏左侧的网站图标 > “网站设置” > “摄像头” > “允许”，然后重新检查权限。";
  }

  function drawHandLandmarks(results) {
    const canvas = elements.handCanvas;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio, 2);
    const width = Math.max(1, Math.floor(rect.width * ratio));
    const height = Math.max(1, Math.floor(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    detectionContext.clearRect(0, 0, width, height);
    const hands = results?.landmarks || results?.multiHandLandmarks || [];
    if (!hands.length) return;

    detectionContext.save();
    detectionContext.scale(ratio, ratio);
    const cssWidth = width / ratio;
    const cssHeight = height / ratio;

    for (const landmarks of hands) {
      for (const connection of handConnections) {
        const start = landmarks[connection[0]];
        const end = landmarks[connection[1]];
        if (!start || !end) continue;
        detectionContext.beginPath();
        detectionContext.moveTo((1 - start.x) * cssWidth, start.y * cssHeight);
        detectionContext.lineTo((1 - end.x) * cssWidth, end.y * cssHeight);
        detectionContext.strokeStyle = "rgba(255, 208, 108, .5)";
        detectionContext.lineWidth = 1;
        detectionContext.stroke();
      }

      for (const point of landmarks) {
        detectionContext.beginPath();
        detectionContext.arc(
          (1 - point.x) * cssWidth,
          point.y * cssHeight,
          2.2,
          0,
          Math.PI * 2
        );
        detectionContext.fillStyle = "rgba(255, 241, 194, .95)";
        detectionContext.shadowColor = "#ffbb4f";
        detectionContext.shadowBlur = 8;
        detectionContext.fill();
      }
    }
    detectionContext.restore();
  }

  function updatePalmCursor(pose, motion, active) {
    if (!pose || !motion || !active) {
      elements.palmCursor?.classList.remove("active");
      scene.setHandSteer(null);
      return;
    }

    const mirroredX = -(motion.x - 0.5) * 2;
    const vertical = (motion.y - 0.5) * 2;
    const leftPercent = clampNumber((motion.x + 1) / 2, 0, 1) * 100;
    const topPercent = clampNumber(motion.y, 0, 1) * 100;
    const angleDegrees = (pose.palmAngle * 180) / Math.PI;

    elements.palmCursor.style.left = `${leftPercent}%`;
    elements.palmCursor.style.top = `${topPercent}%`;
    elements.palmCursor.querySelector(".palm-arrow").style.transform =
      `translateX(-50%) rotate(${angleDegrees}deg)`;
    elements.palmCursor.classList.add("active");

    scene.setHandSteer({
      x: mirroredX,
      y: vertical,
      angle: pose.palmAngle,
      speed: motion.speed,
    });
  }

  function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function onHandResults(results) {
    const landmarks = results?.landmarks?.[0] || results?.multiHandLandmarks?.[0] || null;
    drawHandLandmarks(results);

    const now = performance.now();
    const event = gestureEngine.update(landmarks, now);
    state.frameCount += 1;
    state.lastDetectionAt = now;
    state.lastEventType = event.type;
    state.gestureEventCount += 1;
    state.lastPose = event.pose
      ? {
          isOpen: event.pose.isOpen,
          isFist: event.pose.isFist,
          isPinching: event.pose.isPinching,
          stableOpen: event.pose.stableOpen,
          stableFist: event.pose.stableFist,
          stablePinch: event.pose.stablePinch,
          extendedCount: event.pose.extendedCount,
          extendedLongCount: event.pose.extendedLongCount,
          pinchRatio: event.pose.pinchRatio,
          extensionRatio: event.pose.extensionRatio,
          palmAngle: event.pose.palmAngle,
          palm: event.pose.palm,
          motion: event.motion,
        }
      : null;

    const retainPresence = core.shouldRetainHandPresence(
      now,
      state.lastHandSeenAt,
      650
    );
    state.cameraHand = Boolean(event.handPresent || retainPresence);

    if (event.handPresent) {
      state.lastHandSeenAt = now;
      updatePalmCursor(event.pose, event.motion, true);

      if (event.type === "pinchStart") {
        state.pinchActive = true;
        if (state.spreadActive && event.pose) {
          const selected = scene.selectPhotoAtHand(
            event.pose.palm.x,
            event.pose.palm.y
          );
          setGesturePhase(
            selected >= 0
              ? `捏合选中照片 ${String(selected + 1).padStart(2, "0")}`
              : "靠近小卡后捏合"
          );
        } else {
          setGesturePhase("先张开手掌展开照片");
        }
      } else if (event.type === "pinchEnd") {
        state.pinchActive = false;
        scene.releasePhoto();
        setGesturePhase(
          state.spreadActive ? "已松开 · 小卡返回公转" : "先张开手掌展开照片"
        );
      } else if (event.type === "spread") {
        setGesturePhase("手掌已识别 · 照片公转已展开");
      } else if (event.type === "collapse") {
        setGesturePhase("握拳保持 · 照片返回礼物");
      } else if (state.spreadActive && event.pose && !event.pose.isPinching) {
        scene.hoverPhotoAtHand(event.pose.palm.x, event.pose.palm.y);
        setGesturePhase("手掌方向 · 准星高亮小卡");
      } else if (event.pose?.stableOpen) {
        setGesturePhase(
          state.spreadActive
            ? "手掌方向 · 控制照片公转"
            : "手掌已识别 · 展开照片"
        );
      } else if (event.pose?.isFist) {
        setGesturePhase(
          state.spreadActive
            ? "握拳保持 · 收拢星尘"
            : "拳头已识别 · 张开手掌展开"
        );
      } else {
        setGesturePhase("手掌方向 · 控制照片公转");
      }

      elements.gestureHud.classList.add("active");
    } else if (!retainPresence) {
      updatePalmCursor(null, null, false);
      setGesturePhase("将手放入取景框");
      elements.gestureHud.classList.remove("active");
      state.pinchActive = false;
    }

    if (event.type === "spread") {
      setSpreadActive(true, "camera");
    } else if (event.type === "collapse") {
      setSpreadActive(false, "camera");
    }

    refreshHandInput();
  }
  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = [...document.scripts].find(
        (script) => script.src === new URL(src, document.baseURI).href
      );
      if (existing?.dataset.loaded === "true") {
        resolve();
        return;
      }

      const script = existing || document.createElement("script");
      script.src = src;
      script.async = true;
      script.addEventListener(
        "load",
        () => {
          script.dataset.loaded = "true";
          resolve();
        },
        { once: true }
      );
      script.addEventListener(
        "error",
        () => reject(new Error(`无法加载 ${src}`)),
        { once: true }
      );
      if (!existing) document.head.appendChild(script);
    });
  }

  async function getFileMediaPipeAssetUrls() {
    if (location.protocol !== "file:") return null;
    if (!fileMediaPipeAssetUrlsPromise) {
      fileMediaPipeAssetUrlsPromise = (async () => {
        setDockState("正在加载本地手势模型", "首次读取约需数秒");
        await loadScriptOnce("./vendor/mediapipe-tasks-assets.js");
        if (!window.MediaPipeTasksAssetBundle?.createURLs) {
          throw new Error("本地 MediaPipe 资源包未就绪");
        }
        return window.MediaPipeTasksAssetBundle.createURLs();
      })();
    }
    return fileMediaPipeAssetUrlsPromise;
  }

  function webGLRendererInfo() {
    const context = scene.renderer.getContext();
    const extension = context.getExtension("WEBGL_debug_renderer_info");
    return extension
      ? context.getParameter(extension.UNMASKED_RENDERER_WEBGL)
      : "";
  }

  function canUseHandWorker() {
    return typeof Worker === "function" && location.protocol !== "file:";
  }

  function workerModelConfig() {
    const wasmBase = new URL("./vendor/mediapipe-tasks-0.10.3/", document.baseURI).href;
    const modelBase = new URL("./vendor/mediapipe-tasks/", document.baseURI).href;
    return {
      wasmBase: new URL("./wasm/", wasmBase).href,
      wasmLoaderPath: new URL("./wasm/vision_wasm_internal.js", wasmBase).href,
      wasmGzip: new URL("./wasm/vision_wasm_internal.wasm.gz", wasmBase).href,
      modelGzip: new URL("./hand_landmarker.task.gz", modelBase).href,
      modelPath: new URL("./hand_landmarker.task", modelBase).href,
      fallbackWasmBase:
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm",
      fallbackModelPath:
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    };
  }

  async function ensureWorkerHands() {
    if (state.worker && state.workerReady) return state.hands;
    if (state.workerReadyPromise) return state.workerReadyPromise;

    state.detectorMode = "worker";
    state.detectorStage = "starting-worker";
    scene.setModelLoading(false);
    const config = workerModelConfig();
    const delegate = core.chooseInferenceDelegate(webGLRendererInfo(), isMobile);
    const worker = new Worker(
      new URL("./src/hand-worker.js?v=20261203a", document.baseURI),
      { type: "classic" }
    );
    state.worker = worker;

    state.workerReadyPromise = new Promise((resolve, reject) => {
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error("手势 Worker 初始化超时"));
      }, 60000);

      worker.onerror = (event) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        reject(new Error(event.message || "手势 Worker 启动失败"));
      };

      worker.onmessage = (event) => {
        const message = event.data || {};
        if (message.type === "ready") {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          state.workerReady = true;
          state.detectorDelegate = message.delegate;
          state.detectorStage = "ready";
          state.hands = {
            mode: "worker",
            detectForVideo() {},
          };
          scene.setModelLoading(false);
          setDockState(
            "手势模型已就绪",
            message.delegate === "GPU" ? "GPU 后台识别" : "CPU 后台识别"
          );
          resolve(state.hands);
          return;
        }

        if (message.type === "status") {
          setDockState("正在加载手势模型", message.message || "请稍候");
          return;
        }

        if (message.type === "initError") {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          reject(new Error(message.message || "手势 Worker 初始化失败"));
          return;
        }

        if (message.type === "result") {
          state.workerBusy = false;
          state.inferenceMs = message.inferenceMs || state.inferenceMs;
          state.inferenceCount += 1;
          onHandResults({
            landmarks: message.landmarks || [],
            multiHandLandmarks: message.landmarks || [],
          });
          return;
        }

        if (message.type === "frameError") {
          state.workerBusy = false;
          console.warn("Worker frame failed:", message.message);
        }
      };

      worker.postMessage({
        type: "init",
        wasmBase: config.wasmBase,
        wasmLoaderPath: config.wasmLoaderPath,
        wasmGzip: config.wasmGzip,
        modelGzip: config.modelGzip,
        modelPath: config.modelPath,
        fallbackWasmBase: config.fallbackWasmBase,
        fallbackModelPath: config.fallbackModelPath,
        delegate,
      });
    }).catch((error) => {
      worker.terminate();
      state.worker = null;
      state.workerReady = false;
      state.workerReadyPromise = null;
      state.detectorStage = "error";
      scene.setModelLoading(false);
      throw error;
    });

    return state.workerReadyPromise;
  }

  async function ensureHands() {
    if (state.hands) return state.hands;
    if (canUseHandWorker()) {
      return ensureWorkerHands();
    }
    return ensureMainThreadHands();
  }

  async function ensureMainThreadHands() {
    state.detectorMode = "main";
    if (state.hands) return state.hands;
    if (detectorLoadingPromise) return detectorLoadingPromise;
    if (!window.Vision?.HandLandmarker || !window.Vision?.FilesetResolver) {
      throw new Error("MediaPipe HandLandmarker 脚本未加载");
    }

    detectorLoadingPromise = (async () => {
      state.detectorStage = "loading-fileset";
      scene.setModelLoading(true);
      const fileAssetUrls = await getFileMediaPipeAssetUrls();
      const usePublicCdn =
        location.protocol === "https:" &&
        !["localhost", "127.0.0.1"].includes(location.hostname);
      const wasmBase = usePublicCdn
        ? "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm"
        : new URL("./vendor/mediapipe-tasks/wasm/", document.baseURI).href;
      const modelPath =
        fileAssetUrls?.["hand_landmarker.task"] ||
        (usePublicCdn
          ? "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
          : new URL("./vendor/mediapipe-tasks/hand_landmarker.task", document.baseURI).href);
      const fileset = fileAssetUrls
        ? {
            wasmLoaderPath: fileAssetUrls["wasm/vision_wasm_internal.js"],
            wasmBinaryPath: fileAssetUrls["wasm/vision_wasm_internal.wasm"],
          }
        : await window.Vision.FilesetResolver.forVisionTasks(wasmBase);

      state.detectorStage = "creating-detector";
      const preferredDelegate = core.chooseInferenceDelegate(webGLRendererInfo(), isMobile);
      const createDetector = (delegate) =>
        window.Vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: modelPath,
            delegate,
          },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.42,
          minHandPresenceConfidence: 0.42,
          minTrackingConfidence: 0.35,
        });

      const createDetectorWithTimeout = async (delegate, timeoutMs = 45000) => {
        let timeoutId;
        try {
          return await Promise.race([
            createDetector(delegate),
            new Promise((_, reject) => {
              timeoutId = setTimeout(() => {
                reject(new Error(`${delegate} detector initialization timed out`));
              }, timeoutMs);
            }),
          ]);
        } finally {
          clearTimeout(timeoutId);
        }
      };

      let detector;
      let activeDelegate = preferredDelegate;
      try {
        detector = await createDetectorWithTimeout(preferredDelegate, preferredDelegate === "GPU" ? 18000 : 45000);
      } catch (error) {
        if (preferredDelegate !== "GPU") throw error;
        console.warn("GPU delegate unavailable, falling back to CPU.");
        activeDelegate = "CPU";
        detector = await createDetectorWithTimeout("CPU", 45000);
      }

      state.detectorDelegate = activeDelegate;
      state.hands = detector;
      state.detectorStage = "ready";
      scene.setModelLoading(false);
      setDockState(
        "手势模型已就绪",
        activeDelegate === "GPU" ? "GPU 快速识别" : "CPU 流畅识别"
      );
      return detector;
    })();

    try {
      return await detectorLoadingPromise;
    } catch (error) {
      detectorLoadingPromise = null;
      state.detectorStage = "error";
      scene.setModelLoading(false);
      throw error;
    }
  }

  async function detectionLoop() {
    if (!state.detectionRunning) return;
    const video = elements.cameraVideo;

    try {
      const detector = await ensureHands();
      const hasNewFrame =
        video.readyState >= 2 &&
        !video.paused &&
        !video.ended &&
        video.currentTime !== state.lastVideoTime;

      if (hasNewFrame) {
        state.lastVideoTime = video.currentTime;
        const timestamp = Math.max(
          performance.now(),
          state.lastInferenceTimestamp + 1
        );

        if (state.detectorMode === "worker") {
          if (state.workerReady && !state.workerBusy) {
            state.workerBusy = true;
            state.lastInferenceTimestamp = timestamp;
            try {
              const bitmap = await createImageBitmap(video);
              state.worker.postMessage(
                { type: "frame", bitmap, timestamp },
                [bitmap]
              );
            } catch (error) {
              state.workerBusy = false;
              throw error;
            }
          }
        } else {
          const inferenceStarted = performance.now();
          const results = detector.detectForVideo(video, timestamp);
          state.lastInferenceTimestamp = timestamp;
          const inferenceDuration = performance.now() - inferenceStarted;
          state.inferenceMs = state.inferenceMs
            ? state.inferenceMs * 0.78 + inferenceDuration * 0.22
            : inferenceDuration;
          state.inferenceCount += 1;
          onHandResults(results);
        }
      }
    } catch (error) {
      console.error("Hand tracking failed", error);
      state.detectionRunning = false;
      state.workerBusy = false;
      if (state.detectorMode === "worker") {
        state.worker?.terminate();
        state.worker = null;
        state.workerReady = false;
        state.workerReadyPromise = null;
        state.detectorMode = "main";
      } else {
        state.hands?.close?.();
        state.hands = null;
      }
      detectorLoadingPromise = null;
      scene.setModelLoading(false);
      setDockState("手势模型加载失败", "鼠标、触控和空格键仍可交互");
      setStatus("手势识别不可用 · 触控模式就绪", "warning");
      showToast("手势模型未能启动；已自动保留触控手势。", "!", 6000);
      return;
    }

    if (state.detectionRunning) {
      state.detectionFrame = requestAnimationFrame(detectionLoop);
    }
  }
  function startDetectionLoop() {
    if (state.detectionRunning) return;
    state.detectionRunning = true;
    state.lastVideoTime = -1;
    state.lastInferenceTimestamp = performance.now();
    state.detectionFrame = requestAnimationFrame(detectionLoop);
  }

  function stopDetectionLoop() {
    state.detectionRunning = false;
    cancelAnimationFrame(state.detectionFrame);
    gestureEngine.update(null, performance.now());
    state.cameraHand = false;
    detectionContext.clearRect(
      0,
      0,
      elements.handCanvas.width,
      elements.handCanvas.height
    );
    refreshHandInput();
  }

  function stopMediaTracks() {
    if (state.stream) {
      for (const track of state.stream.getTracks()) track.stop();
      state.stream = null;
    }
  }

  function closeCamera({ hideDock = true, silent = false } = {}) {
    stopMediaTracks();
    stopDetectionLoop();
    scene.setCameraPerformance(false);
    state.videoSource = null;
    state.cameraHand = false;
    elements.cameraVideo.pause();
    elements.cameraVideo.srcObject = null;
    elements.cameraVideo.removeAttribute("src");
    elements.videoShell.classList.remove("has-video");
    elements.gestureHud.classList.remove("active");
    setGesturePhase("等待手势");
    setDockState("摄像头已关闭", "自动演示继续运行");
    setCameraToggle(false, "开启手势");
    setStatus("摄像头关闭 · 自动演示中");
    clearCameraError();
    scene.setHand(0);
    scene.setHandSteer(null);
    if (hideDock) {
      setTimeout(() => {
        if (!state.stream && !state.uploading) elements.cameraDock.hidden = true;
      }, 380);
    }
    if (!silent) showToast("摄像头已关闭，粒子树继续自动旋转。", "✦", 2600);
  }

  async function checkPermissionState() {
    if (!navigator.permissions?.query) return "unknown";
    try {
      state.permissionStatus = await navigator.permissions.query({ name: "camera" });
      state.permissionStatus.onchange = () => {
        if (state.permissionStatus.state === "granted") {
          setStatus("摄像头权限已允许 · 可开启手势", "warning");
        }
      };
      return state.permissionStatus.state;
    } catch {
      return "unknown";
    }
  }

  function cameraLabelForDisplay(label, index) {
    const name = label || `摄像头 ${index + 1}`;
    if (
      /virtual|obs|vtube|webcast|manycam|snap camera|droidcam|epoccam|iriun|smart connect/i.test(
        name
      )
    ) {
      return `${name}（虚拟）`;
    }
    return name;
  }

  async function refreshCameraDevices(selectedId = null) {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter((device) => device.kind === "videoinput");
    const current =
      selectedId || state.currentDeviceId || state.preferredDeviceId || "";

    elements.cameraSelect.replaceChildren();
    const automatic = document.createElement("option");
    automatic.value = "";
    automatic.textContent = "自动选择真实摄像头";
    elements.cameraSelect.appendChild(automatic);

    cameras.forEach((camera, index) => {
      const option = document.createElement("option");
      option.value = camera.deviceId;
      option.textContent = cameraLabelForDisplay(camera.label, index);
      elements.cameraSelect.appendChild(option);
    });

    if (current && cameras.some((camera) => camera.deviceId === current)) {
      elements.cameraSelect.value = current;
    } else {
      elements.cameraSelect.value = "";
    }
    elements.cameraSelect.disabled = cameras.length === 0;
    return cameras;
  }

  async function acquireCameraStream(deviceId = "") {
    const video = {
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 24, max: 24 },
    };
    if (deviceId) {
      video.deviceId = { exact: deviceId };
    } else {
      video.facingMode = { ideal: "user" };
    }

    try {
      return await navigator.mediaDevices.getUserMedia({ audio: false, video });
    } catch (error) {
      if (deviceId && error.name === "OverconstrainedError") {
        delete video.deviceId;
        video.facingMode = { ideal: "user" };
        return navigator.mediaDevices.getUserMedia({ audio: false, video });
      }
      throw error;
    }
  }

  async function requestCamera(deviceOverride = "") {
    if (state.requesting) return;
    openDock();
    clearCameraError();
    state.requesting = true;
    state.uploading = false;
    setCameraToggle(false, "等待浏览器授权", true);
    setDockState("正在请求摄像头权限", "请在浏览器弹窗中由你决定");
    setStatus("等待操作者授权摄像头", "warning");

    if (!window.isSecureContext) {
      state.requesting = false;
      showCameraError({ name: "SecurityError" });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      state.requesting = false;
      showCameraError({ name: "NotSupportedError" });
      return;
    }

    const permission = await checkPermissionState();
    if (permission === "denied") {
      state.requesting = false;
      showCameraError({ name: "NotAllowedError" });
      return;
    }

    try {
      closeCamera({ hideDock: false, silent: true });
      const initialDevice =
        deviceOverride || state.preferredDeviceId || "";
      let stream = await acquireCameraStream(initialDevice);
      let devices = await refreshCameraDevices();
      let currentDevice =
        stream.getVideoTracks()[0]?.getSettings().deviceId || "";

      if (!deviceOverride) {
        const preferred = core.choosePreferredCamera(
          devices,
          state.preferredDeviceId
        );
        if (preferred && preferred !== currentDevice) {
          setDockState("正在切换到真实摄像头", "优先避开虚拟摄像头");
          stream.getTracks().forEach((track) => track.stop());
          stream = await acquireCameraStream(preferred);
          currentDevice =
            stream.getVideoTracks()[0]?.getSettings().deviceId || preferred;
        }
      }

      state.stream = stream;
      state.currentDeviceId = currentDevice;
      state.preferredDeviceId = currentDevice;
      if (currentDevice) {
        localStorage.setItem("particle-noel-camera", currentDevice);
      }
      devices = await refreshCameraDevices(currentDevice);
      state.videoSource = "camera";
      elements.cameraVideo.srcObject = stream;
      elements.cameraVideo.loop = false;
      await elements.cameraVideo.play();
      setDockState("摄像头已开启", "后台正在加载手势识别模型");
      scene.setCameraPerformance(true);
      elements.videoShell.classList.add("has-video");
      elements.cameraVideo.classList.add("camera-active");
      setCameraToggle(true, "关闭手势");
      const activeLabel =
        stream.getVideoTracks()[0]?.label || "当前摄像头";
      setDockState("摄像头识别已开启", `${activeLabel} · 将手掌放入取景框`);
      setStatus("摄像头识别中 · 授权成功", "live");
      setGesturePhase("将手放入取景框");
      elements.gestureHud.classList.add("active");
      showToast("摄像头已由你授权，可以开始手势互动。", "●", 3300);
      startDetectionLoop();
    } catch (error) {
      console.warn("Camera request unavailable:", error.name || error.message);
      stopMediaTracks();
      showCameraError(error);
    } finally {
      state.requesting = false;
      if (state.stream) {
        setCameraToggle(true, "关闭手势", false);
      } else {
        setCameraToggle(false, "开启手势", false);
      }
    }
  }

  async function replayUploadedVideo(file) {
    if (!file) return;
    closeCamera({ hideDock: false, silent: true });
    state.uploading = true;
    openDock();
    clearCameraError();
    setDockState("正在载入手势视频", file.name);
    setStatus("本地视频手势识别", "warning");

    const url = URL.createObjectURL(file);
    elements.cameraVideo.srcObject = null;
    elements.cameraVideo.src = url;
    elements.cameraVideo.loop = true;
    elements.cameraVideo.muted = true;
    elements.videoShell.classList.add("has-video");
    try {
      await elements.cameraVideo.play();
      state.videoSource = "upload";
      setCameraToggle(false, "导入手势视频");
      setDockState("已切换为本地手势视频", "画面只在当前设备处理");
      setGesturePhase("正在识别视频中的手势");
      startDetectionLoop();
      showToast("手势视频已在本机载入，不会上传。", "▶", 3600);
    } catch (error) {
      console.error(error);
      setDockState("视频无法播放", "请换一段 MP4 或 WebM 视频");
      showToast("无法播放该视频，请尝试 MP4 或 WebM。", "!", 4200);
    } finally {
      state.uploading = false;
    }
  }

  function bindPointerFallback() {
    const canvas = scene.renderer.domElement;

    const updatePointerSteer = (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) / Math.max(rect.width, 1);
      const y = (event.clientY - rect.top) / Math.max(rect.height, 1);
      scene.setHandSteer({
        x: -(x - 0.5) * 2,
        y: (y - 0.5) * 2,
        angle: 0,
        speed: 0.55,
      });
      return { x, y };
    };

    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      state.pointerId = event.pointerId;
      state.pointerDownAt = performance.now();
      state.pointerPressureUntil = state.pointerDownAt + 1100;
      updatePointerSteer(event);
      refreshHandInput();
      setGesturePhase("触控模拟 · 按住为拳头");
      elements.gestureHud.classList.add("active");
    });

    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch" && event.pointerId !== state.pointerId) return;
      state.pointerPressureUntil =
        performance.now() + (event.pointerType === "touch" ? 750 : 620);
      updatePointerSteer(event);
      refreshHandInput();
    });

    const releasePointer = (event) => {
      if (state.pointerId !== event.pointerId) return;
      const heldFor = performance.now() - state.pointerDownAt;
      const normalized = updatePointerSteer(event);
      state.pointerId = null;
      state.pointerPressureUntil = performance.now() + 800;

      if (heldFor >= 260) {
        setSpreadActive(true, "pointer");
        setGesturePhase("触控张开 · 星尘保持展开");
      } else if (state.spreadActive) {
        const selected = scene.selectPhotoAtHand(normalized.x, normalized.y);
        if (selected >= 0) {
          setGesturePhase(`鼠标选中照片 ${String(selected + 1).padStart(2, "0")}`);
          showToast("已选中照片 · 再次点击空白处返回公转", "◧", 2600);
        } else {
          scene.releasePhoto();
          setGesturePhase("小卡继续公转");
        }
      }

      refreshHandInput();
    };

    canvas.addEventListener("pointerup", releasePointer);
    canvas.addEventListener("pointercancel", releasePointer);
    canvas.addEventListener("pointerleave", () => {
      if (state.pointerId === null) {
        state.pointerPressureUntil = 0;
        elements.gestureHud.classList.remove("active");
        setGesturePhase("等待手势");
        if (!state.cameraHand) scene.setHandSteer(null);
        refreshHandInput();
      }
    });
  }
  function bindControls() {
    elements.cameraToggle.addEventListener("click", () => {
      if (state.stream || state.videoSource === "upload") {
        closeCamera();
      } else if (!state.requesting) {
        requestCamera();
      }
    });

    elements.retryCamera.addEventListener("click", () => requestCamera());
    elements.settingsHelp.addEventListener("click", () => {
      const instruction = settingsInstructions();
      elements.cameraErrorText.textContent = instruction;
      showToast(instruction, "⚙", 8000);
    });

    elements.dockClose.addEventListener("click", () => {
      elements.cameraDock.hidden = true;
    });

    elements.burstButton.addEventListener("click", () => toggleSpread("button"));
    elements.cameraSelect.addEventListener("change", () => {
      const deviceId = elements.cameraSelect.value;
      state.preferredDeviceId = deviceId;
      if (deviceId) {
        localStorage.setItem("particle-noel-camera", deviceId);
      } else {
        localStorage.removeItem("particle-noel-camera");
      }
      requestCamera(deviceId);
    });
    navigator.mediaDevices?.addEventListener?.("devicechange", () => {
      refreshCameraDevices(state.currentDeviceId);
    });
    elements.videoUpload.addEventListener("change", (event) => {
      replayUploadedVideo(event.target.files?.[0]);
    });

    elements.photoUpload.addEventListener("change", async (event) => {
      const files = Array.from(event.target.files || []);
      event.target.value = "";
      if (!files.length) return;

      if (!state.spreadActive) setSpreadActive(true, "button");
      setGesturePhase("正在制作自定义照片卡");
      const loaded = await scene.setCustomPhotos(files);
      if (loaded > 0) {
        setGesturePhase(`${loaded} 张自定义照片已挂入公转队列`);
        showToast(
          `${loaded} 张照片已保存在当前页面，不会上传`,
          "◧",
          3600
        );
      } else {
        setGesturePhase("照片读取失败");
        showToast("图片无法读取，请换一组 PNG/JPG。", "!", 3600);
      }
    });

    addEventListener("keydown", (event) => {
      if (
        event.code === "Space" &&
        !["INPUT", "TEXTAREA", "BUTTON"].includes(document.activeElement?.tagName)
      ) {
        event.preventDefault();
        toggleSpread("keyboard");
      }
    });

    bindPointerFallback();

    setInterval(() => {
      const pointerAlive = performance.now() < state.pointerPressureUntil;
      if (!pointerAlive && !state.cameraHand && !state.pointerId) {
        state.pointerPresence = false;
        scene.setHand(0);
        if (!state.stream && state.videoSource !== "upload") {
          elements.gestureHud.classList.remove("active");
          setGesturePhase(
            state.spreadActive ? "星尘保持展开 · 握拳收拢" : "等待手势"
          );
        }
      }

      const speed = 1 + (state.cameraHand || state.pointerPresence ? 3.4 : 0);
      elements.speedBar.style.width = `${Math.round((speed / 4.4) * 100)}%`;
      if (state.cameraHand) {
        elements.gestureHudLabel.textContent = "HAND PRESENCE";
        elements.gestureHudValue.textContent = `旋转 ×${speed.toFixed(1)}`;
      } else if (state.pointerPresence) {
        elements.gestureHudLabel.textContent = "POINTER MOTION";
        elements.gestureHudValue.textContent = `旋转 ×${speed.toFixed(1)}`;
      } else {
        elements.gestureHudLabel.textContent = "AUTO ROTATION";
        elements.gestureHudValue.textContent = "舒适匀速";
      }
    }, 120);
  }

  bindControls();

  setTimeout(() => {
    showToast(
      window.isSecureContext
        ? "点击右上角开关，由你确认是否允许摄像头。"
        : "双击“启动圣诞树.cmd”可启用摄像头；当前仍可触控互动。",
      "✦",
      5200
    );
  }, 1500);

  if (canUseHandWorker()) {
    setTimeout(() => {
      if (!state.hands && !state.workerReadyPromise) {
        ensureHands().catch((error) => {
          console.warn("Gesture model preload failed:", error.message);
        });
      }
    }, 1800);
  }

  function getDebugState() {
    const track = state.stream?.getVideoTracks?.()[0] || null;
    return {
      secureContext: window.isSecureContext,
      permission: state.permissionStatus?.state || "unknown",
      cameraActive: Boolean(state.stream),
      videoSource: state.videoSource,
      currentDeviceId: state.currentDeviceId,
      activeCameraLabel: track?.label || null,
      activeCameraSettings: track?.getSettings?.() || null,
      video: {
        readyState: elements.cameraVideo.readyState,
        width: elements.cameraVideo.videoWidth,
        height: elements.cameraVideo.videoHeight,
        paused: elements.cameraVideo.paused,
      },
      mediaPipeLoaded: Boolean(state.hands),
      detector: "HandLandmarker",
      detectorMode: state.detectorMode,
      delegate: state.detectorDelegate,
      detectorStage: state.detectorStage,
      inferenceMs: state.inferenceMs,
      inferenceCount: state.inferenceCount,
      detectionRunning: state.detectionRunning,
      frameCount: state.frameCount,
      lastDetectionAt: state.lastDetectionAt,
      lastEventType: state.lastEventType,
      lastPose: state.lastPose,
      spreadActive: state.spreadActive,
      spreadValue: scene.spread,
      selectedPhoto: scene.selectedPhoto?.userData.index ?? null,
      customPhotoLoaded: scene.customPhotoLoaded,
      customPhotoCount: scene.customPhotoCount,
      photoCardCount: scene.photoCards.length,
      handSteer: { ...scene.handSteer.current },
    };
  }

  window.christmasTree = {
    scene,
    burst: () => setSpreadActive(true, "api"),
    collapse: () => setSpreadActive(false, "api"),
    setSpread: setSpreadActive,
    toggleSpread,
    requestCamera,
    closeCamera,
    ensureHands,
    getDebugState,
  };
})();




























