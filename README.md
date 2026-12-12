# 雪夜圣诞树

一个基于 **Vite + 原生 TypeScript + Three.js r187（WebGPU + TSL）+ MediaPipe Tasks Vision + Web Audio API** 构建的零外连、高完成度圣诞节互动 3D Web 应用，支持一键部署至 **Cloudflare Pages**。

轻点礼盒或贺卡，星星会从盒中飞出，在雪地落下后盘旋点亮七层圣诞树。单手比心约 0.6 秒或轻点召唤按钮可请出圣诞老人。鼠标拖动或单指滑动可转动视角，滚轮或双指可缩放。底部按钮可开启摄像头手势和音乐。使用专属收礼链接时，树会在中央点亮，再移到左侧，右侧随后逐字写出姓名、祝福和落款，写完后播放烟花。手机横屏观赏专属场景。

## 核心特性

- **Three.js r187 现代 WebGPU + TSL 管线**：
  - 使用 `WebGPURenderer` + `RenderPipeline` + HDR 分层 `bloom`（阈值 `1.04`，松枝保持深邃祖母绿 LDR 不发白，香槟金丝带、彩灯、树顶星芒选择性触发柔和辉光）。
  - 全部 GPU 存储缓冲采用 `vec4` 打包与只读 PBO 兼容模式。桌面 WebGPU 使用 56,000 颗主粒子和 1,150 片雪花，移动设备或 WebGL 2 使用 20,000 颗主粒子和 700 片雪花。收礼页只计算圣诞树粒子，保留旧祝福链接的星座字段解析。
  - `SpriteNodeMaterial` 渲染远景细雪 / 中景主雪 / 近景柔焦雪片三档景深的飘雪，粒子随低频阵风摇曳，靠近树体时染上暖光。可切换 360° 环绕雪村与 2D 电影雪村。
- **圣诞树开场**：星星落下时的光在雪面扩散，随后沿金色丝带上升，点亮松枝、彩灯和四芒树顶星。
- **全本地化 MediaPipe 手势互动**：
  - 点击摄像头按钮后才请求授权。移动手掌可转动视角，张开手掌可让暖光沿丝带爬到树顶。
  - 支持 `GPU → CPU` 委托自动回退、18 fps 推理节流和后台暂停。
- **Web Audio 音乐与节拍**：
  - `fftSize = 2048` 拆解低/中/高频（20–250 / 250–4000 / 4000–20000 Hz），低频差分节拍检测实时驱动粒子脉冲与 Bloom 强度。
  - 背景音乐默认开启，优先使用 `public/audio/jingle-bells.mp3`，或使用内置的八音盒《Jingle Bells》。浏览器拦截有声自动播放时，首次交互后启动。开盒、掠过雪村、落地和雪环扩散都有独立音效。

---

## 本地启动

环境要求：Node.js `>= 20`。

```bash
# 1. 安装精确锁定依赖
npm install

# 2. 同步本地 MediaPipe WASM 与 hand_landmarker.task 模型
npm run sync:mediapipe

# 3. 启动开发服务器
npm run dev
```

打开浏览器访问：`http://localhost:5173/`。

## 本机制礼台

首次在制礼电脑运行 `npm run gift:keys` 初始化 Ed25519 密钥，再运行 `npm run maker` 并打开 `http://127.0.0.1:5175/`。制作台在本机签发带 `?g=…&sig=…` 的链接。签名覆盖站点地址和祝福内容，请填写收礼人实际打开的站点首页地址。

制作台默认填入正式站点 `http://101.35.46.125:8082/`。可点「本机预览」切换到开发地址，或手动填写其他收礼站点。

私钥留在制礼电脑的用户目录 `.christmas-gift/gift-private.pem`，建议备份并妥善保管。生成命令会复用已有密钥。收礼服务器只需要同目录里的 `gift-public.pem`。制作台及签发接口只在本机运行。

## 部署仅限专属链接的收礼站点

要让裸地址返回 403，用签名收礼服务托管构建产物。旧的 `#g=` 链接在签名站点需要重新签发。原有本地开发地址 `http://127.0.0.1:5173/` 仍可用于预览。

1. 在项目目录运行 `npm run build`。部署 `dist/`、`server/giftServer.mjs`、`server/giftSignatures.mjs`、`scripts/serve-gifts.mjs` 和签发公钥到服务器，保留这些文件的目录结构。
2. 用服务器的进程管理器运行下面的命令。示例公开地址为 `http://101.35.46.125:8082/`，本机验签服务监听 `127.0.0.1:8083`。

```sh
GIFT_PUBLIC_URL='http://101.35.46.125:8082/' \
GIFT_PUBLIC_KEY_FILE='/srv/christmas/gift-public.pem' \
GIFT_DIST_DIR='/srv/christmas/dist' \
node /srv/christmas/scripts/serve-gifts.mjs
```

3. 在该收礼站点的 Nginx 配置中，把原先直接提供静态文件的入口替换为下面的代理，并移除这个站点其他直接公开 `dist` 的规则。用 `nginx -t` 检查配置后重载。

```nginx
location / {
    proxy_pass http://127.0.0.1:8083;
    proxy_set_header Host $http_host;
    proxy_cache off;
    access_log off;
}
```

4. 在制作台输入正式地址并签发链接。用无痕窗口确认完整链接能播放，直接打开站点首页或 `/index.html` 返回 403。

### 排查雪村缺图

若能看见主树但缺少山脉、木屋或松树，请在浏览器网络面板筛选 `scenes/`，从完整签名链接重新加载。`alpine-mountains.png`、`cottages-atlas.png`、`foreground-spruce.png`、`village-main.jpg` 应返回 200 和匹配的图片类型。403 时检查收礼服务版本、会话 Cookie 和反向代理，404 时检查 `dist/scenes/`。签名服务重启后旧会话会失效，重新打开完整签名链接可获取新会话。仅更新 `dist/` 无法更新服务端的资源规则。

网络中断、服务器临时错误或图片解码失败时，客户端会重试一次。所选场景无法加载时会使用可用的另一套雪村。两套都无法加载时显示静态祝福。

拿到完整链接的人可以查看并转发。祝福内容采用编码，签名用于防篡改。公网建议使用 HTTPS，并在签发和启动服务时填写同一个 HTTPS 地址。服务器或上游代理的日志应避免记录带签名的完整网址。

iPhone 和 Android 可用触控观赏。3D 优先使用 WebGPU，失败时依次使用 WebGL 2 和静态雪夜画面，收礼链接仍可显示祝福。手机访问时建议使用 HTTPS，摄像头需要授权，音乐在浏览器要求时由首次触碰解锁。手写字形基于 [霞鹜文楷轻便版](https://github.com/lxgw/LxgwWenKai-Lite)，字体授权见 `public/fonts/OFL.txt`。

---

## MediaPipe 模型准备

执行 `npm run sync:mediapipe`（以及 `npm run build` 前置钩子 `prebuild`）会自动完成两件事：

1. 将 `node_modules/@mediapipe/tasks-vision/wasm` 中的所有文件**原样复制**（不重命名）至 `public/mediapipe/wasm/`。
2. 检查 `public/mediapipe/hand_landmarker.task` 是否存在；若缺失则自动尝试下载至本地。

若处于离线或受限网络环境导致自动下载失败，可手动下载官方模型：
- 下载地址：`https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
- 放置路径：`public/mediapipe/hand_landmarker.task`

> 可选自定义默认背景音乐：将 MP3 文件放至 `public/audio/jingle-bells.mp3` 即可自动替换内置八音盒旋律。

---

## URL 参数用法

开发预览可使用以下查询参数。正式签名服务只接收 `g` 和 `sig`，不要向签名链接追加调试参数。

| 参数 | 说明 | 示例 |
| --- | --- | --- |
| `?webgl` | 强制启用 WebGL 2 后端（用于双路径回归测试） | `?webgl` |

完整示例：

```text
/?webgl
```

---

## 校验与测试命令

```bash
# 运行纯函数单元测试（手势分类与仲裁 / 音频频段与节拍 / 粒子几何采样）
npm test

# 严格 TypeScript 类型检查
npm run typecheck

# 生产构建（自动执行 sync:mediapipe + tsc --noEmit + vite build）
npm run build
```

---

## Cloudflare Pages 一键部署

本项目为纯静态前端产物，内置 `public/_headers` 对 `/mediapipe/*` 与 `/audio/*` 提供长期静态缓存。

### 方式一：Git 仓库自动部署（推荐）
1. 将仓库推送至 GitHub / GitLab。
2. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → 连接你的仓库。
3. 填写构建配置：
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Node version**（环境变量 `NODE_VERSION`）: `22`
4. 点击 **Save and Deploy** 即可生成全球边缘 HTTPS 站点（支持手机摄像头与 WebGPU）。

### 方式二：Wrangler CLI 本地直接发布

```bash
npm run build
npx wrangler pages deploy dist --project-name webgpu-christmas-tree
```
