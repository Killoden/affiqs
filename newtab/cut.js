// Находит персонажа на картинке. Работает в отдельном потоке и только на этом компьютере.
import * as ort from "./ai/ort.webgpu.min.mjs";
const SIDE = 1024;
ort.env.wasm.wasmPaths = new URL("./ai/", import.meta.url).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 2)) : 1;
ort.env.logLevel = "error";

let session = null, gpu = false;
async function open() {
  if (session) return;
  const model = new Uint8Array(await (await fetch(new URL("./ai/isnet.onnx", import.meta.url))).arrayBuffer());
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }).catch(() => null);
  if (adapter?.features.has("shader-f16")) {
    try { session = await ort.InferenceSession.create(model, { executionProviders: ["webgpu"] }); gpu = true; return; }
    catch (e) { console.warn("Видеокарта не подошла, считаю на процессоре:", e); }
  }
  session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
}
const canvas = new OffscreenCanvas(SIDE, SIDE), ctx = canvas.getContext("2d", { willReadFrequently: true });
async function cut(bitmap, longest) {
  const k = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(8, Math.round(bitmap.width * k)), h = Math.max(8, Math.round(bitmap.height * k));
  ctx.fillRect(0, 0, SIDE, SIDE); ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, SIDE, SIDE); bitmap.close();
  const px = ctx.getImageData(0, 0, SIDE, SIDE).data, n = SIDE * SIDE, x = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { x[i] = (px[i * 4] - 128) / 256; x[i + n] = (px[i * 4 + 1] - 128) / 256; x[i + 2 * n] = (px[i * 4 + 2] - 128) / 256; }
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, SIDE, SIDE]) });
  const t = out[session.outputNames[0]], y = t.data, mask = new Uint8Array(w * h);
  for (let r = 0; r < h; r++) {
    const fy = Math.max(0, (r + .5) / h * SIDE - .5), y0 = fy | 0, y1 = Math.min(SIDE - 1, y0 + 1), b = fy - y0;
    for (let c = 0; c < w; c++) {
      const fx = Math.max(0, (c + .5) / w * SIDE - .5), x0 = fx | 0, x1 = Math.min(SIDE - 1, x0 + 1), a = fx - x0;
      const v = (y[y0 * SIDE + x0] * (1 - a) + y[y0 * SIDE + x1] * a) * (1 - b) + (y[y1 * SIDE + x0] * (1 - a) + y[y1 * SIDE + x1] * a) * b;
      mask[r * w + c] = Math.max(0, Math.min(255, v * 255));
    }
  }
  t.dispose?.();
  return { mask, w, h };
}
onmessage = async ({ data }) => {
  try {
    await open();
    if (data.open) return postMessage({ id: data.id, gpu });
    const r = await cut(data.bitmap, data.longest);
    postMessage({ id: data.id, gpu, ...r }, [r.mask.buffer]);
  } catch (e) { postMessage({ id: data.id, error: String(e?.message || e) }); }
};
