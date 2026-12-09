import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ASSETS = [
  {
    url: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
    dest: 'vendor/mediapipe/vision_bundle.mjs',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_internal.js',
    dest: 'vendor/mediapipe/wasm/vision_wasm_internal.js',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_internal.wasm',
    dest: 'vendor/mediapipe/wasm/vision_wasm_internal.wasm',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_nosimd_internal.js',
    dest: 'vendor/mediapipe/wasm/vision_wasm_nosimd_internal.js',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm/vision_wasm_nosimd_internal.wasm',
    dest: 'vendor/mediapipe/wasm/vision_wasm_nosimd_internal.wasm',
  },
  {
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    dest: 'vendor/mediapipe/hand_landmarker.task',
  },
  {
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    dest: 'vendor/mediapipe/face_landmarker.task',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@fontsource/space-grotesk@5.0.18/files/space-grotesk-latin-500-normal.woff2',
    dest: 'assets/fonts/space-grotesk-500.woff2',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@fontsource/space-grotesk@5.0.18/files/space-grotesk-latin-700-normal.woff2',
    dest: 'assets/fonts/space-grotesk-700.woff2',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-thai@5/files/noto-sans-thai-thai-400-normal.woff2',
    dest: 'assets/fonts/noto-sans-thai-thai-400.woff2',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-thai@5/files/noto-sans-thai-thai-700-normal.woff2',
    dest: 'assets/fonts/noto-sans-thai-thai-700.woff2',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-thai@5/files/noto-sans-thai-latin-400-normal.woff2',
    dest: 'assets/fonts/noto-sans-thai-latin-400.woff2',
  },
  {
    url: 'https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-thai@5/files/noto-sans-thai-latin-700-normal.woff2',
    dest: 'assets/fonts/noto-sans-thai-latin-700.woff2',
  },
];

async function downloadFile({ url, dest }) {
  const fullDest = path.join(ROOT, dest);
  try {
    const existing = await fs.stat(fullDest);
    if (existing.size >= 1024) {
      console.log(`CACHED ${(existing.size / 1024).toFixed(1)} KB -> ${dest}`);
      return;
    }
  } catch {
    // not cached yet
  }
  await fs.mkdir(path.dirname(fullDest), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed ${res.status} fetching ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1024) {
    throw new Error(`Unexpectedly small file (${buf.length} bytes) from ${url}`);
  }
  await fs.writeFile(fullDest, buf);
  console.log(`OK ${(buf.length / 1024).toFixed(1)} KB -> ${dest}`);
}

for (const asset of ASSETS) {
  await downloadFile(asset);
}
console.log('All offline MediaPipe & font assets downloaded.');
