# 手势项目调研

调研时间：2026-12-02。

## 相关项目

- [Timo8848/gesture-Christmas_tree-3d_with_photo](https://github.com/Timo8848/gesture-Christmas_tree-3d_with_photo)
  - 56 stars，MIT。
  - Three.js + MediaPipe Tasks Vision。
  - 与本项目最接近：张开手掌散成星云、捏合抓取照片、照片沿树身公转。
  - 值得借鉴的识别方法：用“手腕到中指指根”作为尺度基准；捏合比例按手的大小归一化；先排除握拳再判捏合；预览镜像后再映射横坐标；模型异常时不阻塞 3D 渲染。

- [ErickWendel/live-recognizing-multiple-gestures-tensorflowjs](https://github.com/ErickWendel/live-recognizing-multiple-gestures-tensorflowjs)
  - 180 stars。
  - 使用 TensorFlow.js 做实时多手势识别，适合参考手势状态机和调试展示，但会引入另一套模型与运行时。

- [sanderdesnaijer/map-gesture-controls](https://github.com/sanderdesnaijer/map-gesture-controls)
  - 105 stars。
  - 重点是把手势映射到地图控制，适合参考“手掌位置控制视角、手势持续状态保持”的交互设计。

- [longzheng268/Gesture-Controlled-Particles](https://github.com/longzheng268/Gesture-Controlled-Particles)
  - 12 stars。
  - 手势控制粒子，可作为粒子响应手势速度与方向的参考。

- [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe)
  - 官方 MediaPipe 仓库。
  - 本项目继续使用官方 `HandLandmarker` VIDEO 模式，避免再引入一套浏览器运行时。

## 采用的改进

- `pinchRatio = distance(thumbTip,indexTip) / distance(wrist,middleMCP)`，距离摄像头远近都能稳定比较。
- 握拳判定优先于捏合，避免拇指贴近食指时误判。
- 手掌中心、手掌朝向和移动速度共同驱动照片公转与场景旋转。
- 手掌横坐标做镜像，保证预览中的移动方向和场景响应一致。
- 捏合开始只发一次事件，松开只发一次归位事件，避免卡片反复跳动。
- 模型加载失败时仍保留鼠标、触控与按钮交互。
