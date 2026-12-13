import { existsSync, mkdirSync, rmSync, readdirSync, copyFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const wasmSrcDir = join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const publicMediapipeDir = join(rootDir, 'public', 'mediapipe');
const wasmDestDir = join(publicMediapipeDir, 'wasm');
const modelDestPath = join(publicMediapipeDir, 'hand_landmarker.task');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function syncWasmFiles() {
  if (!existsSync(wasmSrcDir)) {
    console.warn(`[sync-mediapipe] Source wasm dir not found: ${wasmSrcDir}`);
    console.warn('[sync-mediapipe] Run "npm install" first.');
    return;
  }

  mkdirSync(wasmDestDir, { recursive: true });
  // FilesetResolver.forVisionTasks(url) uses classic scripts, with SIMD or without it.
  const entries = readdirSync(wasmSrcDir).filter((name) =>
    /^vision_wasm_(?:nosimd_)?internal\.(?:js|wasm)$/.test(name)
  );
  if (entries.length !== 4) throw new Error('缺少 MediaPipe 运行文件，请检查已安装的 tasks-vision 版本。');
  // Only remove the obsolete generated variants on incremental installs.
  for (const ext of ['js', 'wasm'])
    rmSync(join(wasmDestDir, 'vision_wasm_module_internal.' + ext), { force: true });
  let copiedCount = 0;

  for (const name of entries) {
    const srcPath = join(wasmSrcDir, name);
    const destPath = join(wasmDestDir, name);
    if (statSync(srcPath).isFile()) {
      // Copy verbatim — never rename MediaPipe wasm files
      copyFileSync(srcPath, destPath);
      copiedCount += 1;
    }
  }

  console.log(`[sync-mediapipe] Copied ${copiedCount} WASM assets to public/mediapipe/wasm/`);
}

async function ensureHandLandmarkerModel() {
  mkdirSync(publicMediapipeDir, { recursive: true });
  if (existsSync(modelDestPath) && statSync(modelDestPath).size > 1024 * 100) {
    console.log('[sync-mediapipe] Local model already present: public/mediapipe/hand_landmarker.task');
    return;
  }

  if (process.env.SKIP_MEDIAPIPE_MODEL_DOWNLOAD === '1') {
    console.log('[sync-mediapipe] SKIP_MEDIAPIPE_MODEL_DOWNLOAD=1 set; skipping model download.');
    return;
  }

  console.log('[sync-mediapipe] Local hand_landmarker.task missing. Attempting download...');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(MODEL_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 1024 * 100) {
      throw new Error(`Unexpectedly small model file (${buf.byteLength} bytes)`);
    }
    writeFileSync(modelDestPath, buf);
    console.log(
      `[sync-mediapipe] Downloaded hand_landmarker.task (${(buf.byteLength / (1024 * 1024)).toFixed(2)} MB)`
    );
  } catch (err) {
    console.warn(
      `[sync-mediapipe] Could not download hand_landmarker.task automatically (${err instanceof Error ? err.message : String(err)}).`
    );
    console.warn(
      `[sync-mediapipe] The app will still work seamlessly with touch/mouse controls. To enable webcam hand gestures locally, download:\n  ${MODEL_URL}\nand place it at:\n  public/mediapipe/hand_landmarker.task`
    );
  } finally {
    clearTimeout(timeout);
  }
}

syncWasmFiles();
await ensureHandLandmarkerModel();
