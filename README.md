# Particle Noël

一个由 WebGL 粒子构成的交互式圣诞树。直接双击 `index.html` 即可观看动画并使用摄像头手势；本地服务器作为可选的更轻量加载方式。

在线体验：https://flowerfall-520.github.io/particle-noel/

![粒子圣诞树](docs/preview-tree.png)

![手掌展开后的四臂粒子星系](docs/preview-galaxy.png)

## 启动

先安装依赖并准备本地手势资源：

```powershell
npm install
```

Windows 双击 `启动圣诞树.cmd`，或运行：

```powershell
npm start
```

浏览器会打开 `http://localhost:4173/`。摄像头开关由操作者主动点击，授权框也由浏览器原生显示并由操作者决定。

Chrome 或 Edge 直接双击 `index.html` 时，页面会把本地 MediaPipe 模型转换为 Blob URL，避开 `file://` 对模型文件的跨域限制。首次启用会多花几秒读取约 30MB 的本地资源包。

GitHub Pages 在线版本使用 HTTPS，并从 MediaPipe 官方 CDN 加载手势模型。

## 交互

- 鼠标中键或左键拖拽：环绕观察
- 滚轮或双指捏合：缩放
- 点击“开启手势”：请求摄像头权限，并自动优先选择内置或 USB 真实摄像头
- “输入摄像头”下拉框：可手动切换摄像头，虚拟摄像头会被标记
- 手掌放入镜头：旋转速度逐渐增加
- 张开手掌：所有粒子平滑展开，并持续保持展开状态
- 展开后：粒子形成覆盖整个画面的金、红、青三色四臂螺旋星系
- 握拳保持片刻：粒子平滑收拢
- 鼠标或触控按住片刻后松开：无摄像头时模拟张开手掌
- 空格键或“张开手掌 / 收拢星尘”按钮：切换展开状态
- “导入手势视频”：没有摄像头时仍可测试本地手势识别

摄像头画面只在本机进行识别，不会上传。通过局域网 HTTP 在手机或平板上访问时，需要部署到 HTTPS 才能调用摄像头。

手势识别使用 MediaPipe `HandLandmarker` 的连续视频模式。硬件 WebGL 会启用 GPU delegate；软件渲染环境会自动切换 CPU delegate。摄像头开启时页面会适度降低渲染分辨率，以把资源优先留给手势识别。

## 隐私

- 页面不会自动请求摄像头，只有操作者点击“开启手势”后才调用浏览器授权框。
- 摄像头视频只交给当前浏览器内的 MediaPipe 进行识别，不会上传或保存。
- 项目不包含分析脚本、远程埋点或第三方统计代码。
- 仓库不会提交摄像头诊断截图、浏览器缓存、`.env` 文件或构建产物。

## 许可

本项目代码使用 MIT License。第三方组件与模型来源见
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
