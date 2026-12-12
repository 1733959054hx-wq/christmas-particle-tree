# GEMINI.md — Project Rules & 2026 Three.js r187 Guardrails

本文件固化 **「WebGPU 手势与音画双驱动 3D 粒子圣诞树」** 的技术栈、版本锁定、Three.js r187 硬性 API 红线、双端渲染约束与每轮迭代校验闭环。后续所有开发与重构均须严格遵守。

---

## 1. 技术栈与精确版本锁定

- **框架与构建**：Vite + TypeScript（`vanilla-ts`，**严禁**引入 React / Vue / R3F 等框架，避免高频音画与渲染数据触发额外开销）。
- **依赖锁定**（`package.json` 必须精确锁定以下版本，禁止 `^` / `~` 漂移）：
  - `three`: `0.187.0`
  - `@types/three`: `0.187.0`
  - `@mediapipe/tasks-vision`: 已安装稳定版
  - `vitest`: 单元测试框架
- **零外部运行时依赖**：
  - 严禁加载外部 CDN 字体（使用优雅系统衬线/无衬线/等宽字体栈）。
  - MediaPipe WASM 与 `.task` 模型严格从本地 `/mediapipe/wasm` 与 `/mediapipe/hand_landmarker.task` 加载，不请求外部 CDN。

---

## 2. Three.js r187 硬性 API 红线

### 必须使用的现代导入路径
- 核心类统一从 `three/webgpu` 导入（`WebGPURenderer`, `RenderPipeline`, `SpriteNodeMaterial`, `Sprite`, `Scene`, `PerspectiveCamera`, `ACESFilmicToneMapping` 等）。
- 着色器节点统一从 `three/tsl` 导入（`Fn`, `instancedArray`, `instanceIndex`, `uniform`, `pass`, `uv`, `vec2`, `vec3`, `vec4`, `float`, `color`, `mix`, `sin`, `cos`, `smoothstep`, `screenUV` 等）。
- Bloom 节点从 `three/addons/tsl/display/BloomNode.js` 导入 `bloom`。
- 轨道控制器从 `three/addons/controls/OrbitControls.js` 导入 `OrbitControls`。

### 严禁使用的已废弃 API
- ❌ **严禁** `THREE.PostProcessing` → 统一使用 r183+ `new THREE.RenderPipeline(renderer)`。
- ❌ **严禁** `THREE.Clock` → 使用 `performance.now()`（或 `THREE.Timer`）并强制限制单帧步长 `dt = Math.min(rawDt, 0.05)` 防止切标签页粒子飞散。
- ❌ **严禁** `renderer.renderAsync()` / `renderer.computeAsync()` → 在首帧前显式调用**一次** `await renderer.init()`，之后每帧使用同步 `renderer.compute(...)` 与 `renderPipeline.render()` / `renderer.render(scene, camera)`。
- ❌ **严禁** WebGPU 独占着色器特性（如 `workgroupArray`、`textureStore`、atomic 操作），保证 WebGPU 原生计算与 WebGL 2 自动回退均可正常运行。

### 渲染管线与 HDR 防过曝规范
- `new THREE.WebGPURenderer({ antialias: true, alpha: false, forceWebGL })`，支持 `?webgl` 强制启用 WebGL 2 后端测试。
- 午夜蓝黑径向渐变背景直接写入 `scene.backgroundNode`（Canvas `alpha: false`）。
- `bloom(scenePassColor, strength, radius, threshold)` 返回的是独立辉光层，**必须与原场景颜色相加**：`renderPipeline.outputNode = scenePassColor.add(bloomPass)`。
- **HDR 分层辉光防过曝**：`bloom` 阈值设置在 `0.78 ~ 0.95`（默认 `0.85`）；松枝主体保持 LDR 柔和亮度避免 5.6 万粒子累加发白；仅香槟金丝带、彩灯、树顶星芒与爱心脉冲推高至 HDR 触发辉光。
- `RenderPipeline` + `bloom` 构建与首帧渲染必须包裹安全降级，异常时回退到无 Bloom 的 `renderer.render(scene, camera)`，确保绝不白屏。
- 限制 `devicePixelRatio <= 2`，启用 `THREE.ACESFilmicToneMapping`。

---

## 3. GPU 粒子缓冲与双端稳健性规范

- **强制 `vec4` 打包对齐**：所有粒子存储缓冲均使用 `vec4`（`Float32Array(count * 4)` + `instancedArray(data, 'vec4')`），规避 WGSL/GLSL `vec3` 16 字节对齐陷阱：
  - 可写缓冲（仅两个）：`positionBuffer` (`xyz = pos, w = sizeScale`)、`velocityBuffer` (`xyz = vel, w = energy`)
  - 只读目标缓冲：`formedBuffer` (`xyz = pos, w = role`)、`scatterBuffer` (`xyz = pos, w = seed`)、`heartBuffer` (`xyz = pos, w = pulsePhase`)、`colorBuffer` (`rgb = linearColor, a = hdrGain`)
  - 只读缓冲按需配合 `.setPBO(true)`（如 WebGL 2 后端需要），确保 WebGPU 与 WebGL 2 均零报错。
- 使用 `SpriteNodeMaterial` + 单个 `THREE.Sprite`（`sprite.count = count`，`sprite.frustumCulled = false`）程序化绘制柔和发光圆斑，单 Draw Call 渲染，不依赖外部粒子贴图。
- 粒子规模自适应：桌面 WebGPU 默认 `56,000` 主粒子 + `2,400` 雪花；移动端或 WebGL 2 自动降至 `20,000` 主粒子 + `1,000` 雪花。
- 五层圣诞树造型（`FORMED`）：面积均匀采样祖母绿松枝主体 + 香槟金螺旋丝带 + 暖金/暖红闪烁彩灯 + 地面微光星环底座 + ~2% 树顶闪耀星芒。
- 三态变形：`FORMED`（圣诞树） / `SCATTER`（3D 旋转星空星云） / `HEART`（垂直居中校正的 3D 立体参数化发光爱心 + 金色脉冲辉光 + 祝福卡片）。

---

## 4. 手势追踪、音频引擎与安全生命周期规范

### MediaPipe 手势追踪 (`src/vision/`)
- 纯函数模块 `gestureClassifier.ts`：
  - 3/4 指多数投票：指尖/近节关节到手腕距离比，≥3 指为 `SCATTER`，≤1 指为 `FORMED`。
  - 双手比心（`HEART`）：双手存在，按手掌基准尺度（腕到中指根部）归一化检验双食指尖靠近、双拇指尖靠近、食指尖位于拇指尖上方（`indexTip.y < thumbTip.y`）及双腕间距合理范围。
  - 时间维防抖：连续 4 帧一致才触发确认态切换；**边缘触发仲裁**使手动快捷按钮不被未变化的旧手势顶回。
  - 镜像 x 轴翻转，平滑 `palmOffset`；手离开画面时 `palmOffset` 平滑衰减归零并**维持当前 `activeMode`**。
- 运行时模块 `handTracker.ts`：
  - WASM 由 `scripts/sync-mediapipe.mjs` 从 `node_modules/@mediapipe/tasks-vision/wasm` 原样复制至 `public/mediapipe/wasm`（**严禁重命名**）。
  - `HandLandmarker` 初始化实现 `delegate: "GPU"` -> `"CPU"` 自动回退。
  - 摄像头分辨率 `ideal: 640x480`，推理节流 `>= 55ms`（约 18 fps）；`<video>` 必须带 `playsinline`、`webkit-playsinline`、`muted`、`autoplay`。
  - 销毁时释放 `MediaStream` 与关闭 `HandLandmarker`；权限拒绝或模型缺失时无缝降级至 `OrbitControls` + 快捷按钮。

### Web Audio 音画驱动 (`src/audio/`)
- 纯函数模块 `audioSignal.ts`：`fftSize = 2048`，频段 `20–250 Hz` / `250–4000 Hz` / `4000–20000 Hz`，指数平滑 `alpha = 0.15`，帧间低频差分节拍检测与指数衰减。
- 预分配 `Uint8Array` 在渲染循环外复用，杜绝每帧 GC。
- 探测 `/audio/jingle-bells.mp3` 时**必须校验 `Content-Type` 为 `audio/*`**（不可仅凭 `res.ok`）。
- 内置兜底 `MusicBoxSynth` 必须包含温暖柔和的 `65–130 Hz` 低音伴奏声部，保证无 MP3 时低频与节拍也能正常驱动画面脉冲。
- 支持拖拽/点击上传本地 MP3/WAV；首屏双路径仪式遮罩点击回调中同步触发 `audioContext.resume()` 与 `video.play().catch()`，并监听 `WeixinJSBridgeReady`。

### 安全与生命周期
- URL 参数 `?to=&msg=` 必须严格使用 `textContent` 渲染（禁止 `innerHTML`），并做长度截断（`to <= 24` 字符，`msg <= 140` 字符）。
- 监听 `document.visibilitychange`：页面隐藏时暂停 MediaPipe 推理循环与八音盒调度，恢复可见后重置帧时间防止跳变。

---

## 5. 每阶段校验闭环命令

每完成一个核心阶段，均须执行并全部通过后方可进入下一阶段：

```powershell
# 1. 同步 MediaPipe 本地资源
npm run sync:mediapipe

# 2. 纯函数单元测试（gestureClassifier + audioSignal + treeGeometry）
npx vitest run

# 3. 严格 TypeScript 类型检查
npx tsc --noEmit

# 4. 生产构建校验
npm run build
```

并在阶段 3（最小粒子原型完成）与最终验收阶段分别启动开发服务器，验证默认 WebGPU 与 `?webgl&debug` 双路径均无控制台运行时报错。
