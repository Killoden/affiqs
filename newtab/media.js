// Свои обои: хранит картинки, гифки и видео, проигрывает их и находит персонажа.
(() => {
  const db = fn => new Promise((ok, no) => {
    const r = indexedDB.open("glass", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("f");
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction("f", "readwrite"), x = fn(t.objectStore("f"));
      t.oncomplete = () => { ok(x?.result); r.result.close(); };
      t.onerror = t.onabort = () => { no(t.error); r.result.close(); };
    };
  });
  const get = k => db(s => s.get(k)), put = (k, v) => db(s => s.put(v, k)), del = k => db(s => s.delete(k));
  const zip = async (u8, C) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new C("gzip"))).arrayBuffer());

  const MAX = 3840, THUMB = 200; let light = 0;
  async function thumbOf(source, w, h) {
    const c = new OffscreenCanvas(THUMB, 124), x = c.getContext("2d"), k = Math.max(THUMB / w, 124 / h);
    x.imageSmoothingQuality = "high";
    x.drawImage(source, (THUMB - w * k) / 2, (124 - h * k) / 2, w * k, h * k);
    const d = x.getImageData(0, 0, THUMB, 124).data; let sum = 0; for (let i = 0; i < d.length; i += 16) sum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
    light = sum / (d.length / 16) / 255; // насколько картинка светлая
    return c.convertToBlob({ type: "image/webp", quality: .85 });
  }
  const until = (el, ok, ms = 15000) => new Promise((yes, no) => {
    const t = setTimeout(() => no(new Error("timeout")), ms);
    el.addEventListener(ok, () => { clearTimeout(t); yes(); }, { once: true });
    el.addEventListener("error", () => { clearTimeout(t); no(new Error("Формат не открывается")); }, { once: true });
  });
  async function openVideo(blob) {
    const v = document.createElement("video");
    v.muted = v.loop = v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(blob);
    try { await until(v, "loadeddata"); } catch (e) { URL.revokeObjectURL(v.src); throw e; }
    return v;
  }
  async function decoder(blob) {
    if (!self.ImageDecoder || !await ImageDecoder.isTypeSupported(blob.type).catch(() => false)) return null;
    const d = new ImageDecoder({ data: await blob.arrayBuffer(), type: blob.type });
    await d.tracks.ready; await d.completed.catch(() => {});
    return d;
  }

  // Проверяет файл и кладёт его в хранилище. Возвращает запись для списка.
  async function add(file) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    let kind = "image", w, h, thumb, blob = file;
    if (file.type.startsWith("video/")) {
      const v = await openVideo(file); kind = "video"; w = v.videoWidth; h = v.videoHeight;
      if (!w) throw new Error("В видео нет картинки");
      thumb = await thumbOf(v, w, h); URL.revokeObjectURL(v.src); v.removeAttribute("src");
    } else {
      const d = await decoder(file);
      if (d && d.tracks.selectedTrack?.animated && d.tracks.selectedTrack.frameCount > 1) kind = "anim";
      d?.close();
      const b = await createImageBitmap(file); w = b.width; h = b.height; thumb = await thumbOf(b, w, h);
      const k = MAX / Math.max(w, h);
      if (kind === "image" && k < 1) { // огромные фото ужимаем до 4K, чтобы вкладка открывалась мгновенно
        w = Math.round(w * k); h = Math.round(h * k);
        const c = new OffscreenCanvas(w, h), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, w, h);
        blob = await c.convertToBlob({ type: "image/webp", quality: .96 });
      }
      b.close();
    }
    await db(s => { s.put(blob, "m:" + id); return s.put(thumb, "t:" + id); }); // вместе или никак
    return { id, kind, w, h, dim: +Math.max(.08, Math.min(.34, (light - .3) * .55)).toFixed(2) };
  }
  const pieces = id => IDBKeyRange.bound(`p:${id}:`, `p:${id}:~`);
  const remove = id => db(s => { for (const p of ["m:", "t:", "k:"]) s.delete(p + id); return s.delete(pieces(id)); });

  // ---------- персонаж ----------
  let worker = null, waiting = new Map(), seq = 0, idle = 0;
  function ask(msg, move = []) {
    clearTimeout(idle);
    if (!worker) {
      worker = new Worker("cut.js", { type: "module" });
      worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); data.error ? w?.[1](new Error(data.error)) : w?.[0](data); };
      worker.onerror = e => { for (const w of waiting.values()) w[1](new Error(e.message || "worker")); waiting.clear(); worker?.terminate(); worker = null; };
    }
    return new Promise((ok, no) => { const id = ++seq; waiting.set(id, [ok, no]); worker.postMessage({ ...msg, id }, move); })
      .finally(() => { clearTimeout(idle); idle = setTimeout(() => { if (!waiting.size) { worker?.terminate(); worker = null; } }, 15000); });
  }
  // Маски всех кадров лежат подряд: { times, w, h, data }.
  async function findSubject(item, onProgress, stopped, removed) {
    const blob = await get("m:" + item.id), times = [], masks = []; let w = 0, h = 0, kept = 0;
    // Долгое видео ищется кусками: закрыл вкладку, следующая продолжит с того же места.
    const PIECE = 16;
    const keep = async () => { if (masks.length - kept < PIECE || removed()) return; const part = new Uint8Array(w * h * PIECE); for (let i = 0; i < PIECE; i++) part.set(masks[kept + i], i * w * h); await put(`p:${item.id}:${kept}`, { w, h, times: times.slice(kept, kept + PIECE), data: await zip(part, CompressionStream) }); kept += PIECE; };
    if (item.kind !== "image") for (let p; (p = await get(`p:${item.id}:${kept}`)); kept += PIECE) {
      const d = await zip(p.data, DecompressionStream); ({ w, h } = p); times.push(...p.times);
      for (let i = 0; i < PIECE; i++) masks.push(d.subarray(i * w * h, (i + 1) * w * h));
    }
    const take = async (bitmap, t, longest) => { const r = await ask({ bitmap, longest }, [bitmap]); w = r.w; h = r.h; times.push(t); masks.push(r.mask); };
    if (item.kind === "image") await take(await createImageBitmap(blob), 0, 1024);
    else {
      const { gpu } = await ask({ open: true }), budget = gpu ? 240 : 16;
      if (item.kind === "anim") {
        const d = await decoder(blob), n = d.tracks.selectedTrack.frameCount, step = Math.max(1, Math.ceil(n / budget));
        let t = 0;
        try {
          for (let i = 0; i < n; i++) {
            const { image } = await d.decode({ frameIndex: i }), dur = Math.max(.02, (image.duration || 1e5) / 1e6); // как при показе
            const b = i % step === 0 && i / step >= masks.length ? await createImageBitmap(image) : null; image.close();
            if (b) { await take(b, t, 480); onProgress(i / n); await keep(); }
            t += dur;
            if (stopped()) return null;
          }
        } finally { d.close(); }
      } else {
        const v = await openVideo(blob);
        try {
          if (!isFinite(v.duration)) { v.currentTime = 1e7; await until(v, "seeked"); } // записи с экрана не знают своей длины
          const len = isFinite(v.duration) ? v.duration : v.currentTime, n = Math.max(2, Math.min(budget, Math.ceil(len * 15)));
          if (!(len > 0)) throw new Error("Длина видео неизвестна");
          for (let i = masks.length; i < n; i++) {
            const at = new Promise((ok, no) => until(v, "seeked").then(ok, no)); v.currentTime = Math.max(.001, len * i / n); await at;
            await take(await createImageBitmap(v), len * i / n, 480); onProgress(i / n); await keep();
            if (stopped()) return null;
          }
        } finally { URL.revokeObjectURL(v.src); v.removeAttribute("src"); }
      }
    }
    const all = new Uint8Array(w * h * masks.length); masks.forEach((m, i) => all.set(m, i * w * h));
    const data = await zip(all, CompressionStream); if (removed()) return null;
    await db(s => { s.delete(pieces(item.id)); return s.put({ times, w, h, data }, "k:" + item.id); });
    return { times, w, h, data: all };
  }
  async function subject(id) {
    const k = await get("k:" + id); if (!k) return null;
    return { ...k, data: await zip(k.data, DecompressionStream) };
  }

  // ---------- показ ----------
  // Отдаёт кадры в glass. draw() зовётся, когда появился новый кадр.
  class Player {
    constructor(glass, item, draw) { Object.assign(this, { glass, item, draw, on: true, dead: false, track: null, cur: [-1, -1], now: 0 }); }
    async open() {
      const blob = await get("m:" + this.item.id);
      if (!blob) throw new Error("Файл не найден");
      if (this.item.kind === "video") {
        const v = this.v = await openVideo(blob);
        if (this.dead) return this.close();
        this.glass.setPhoto(v, v.videoWidth, v.videoHeight);
        const next = (_, meta) => { if (this.dead) return; this.glass.setPhoto(v, v.videoWidth, v.videoHeight); this.at(meta.mediaTime); this.draw(); v.requestVideoFrameCallback(next); };
        v.requestVideoFrameCallback(next); if (this.on) v.play().catch(() => {});
      } else if (this.item.kind === "anim") {
        this.d = await decoder(blob);
        const { image } = await this.d.decode({ frameIndex: 0 });
        if (this.dead) { image.close(); return this.close(); }
        this.show(image, 0); this.loop();
      } else {
        const b = await createImageBitmap(blob);
        if (!this.dead) this.glass.setPhoto(b, b.width, b.height);
        b.close();
      }
    }
    show(image, t) { this.glass.setPhoto(image, image.displayWidth, image.displayHeight); image.close(); this.at(t); this.draw(); }
    async loop() {
      const n = this.d.tracks.selectedTrack.frameCount; let i = 0, t = 0, due = performance.now();
      while (!this.dead) {
        const { image } = await this.d.decode({ frameIndex: i }).catch(() => ({}));
        if (!image) return;
        const dur = Math.max(.02, (image.duration || 1e5) / 1e6);
        const wait = due - performance.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); else if (wait < -500) due = performance.now();
        if (this.dead) return image.close();
        this.show(image, t);
        due += dur * 1000; t += dur; if (++i >= n) { i = 0; t = 0; }
        while (!this.on && !this.dead) { await new Promise(r => { this.wake = r; }); due = performance.now(); }
      }
    }
    play(on) {
      if (this.on === on) return; this.on = on;
      if (this.v) on ? this.v.play().catch(() => {}) : this.v.pause();
      if (on) this.wake?.();
    }
    setTrack(k) { this.track = k; this.cur = [-1, -1]; this.glass.cut = !!k; if (k) this.at(this.now); }
    at(t) { // две соседние маски плавно переходят одна в другую
      this.now = t; const k = this.track; if (!k) return;
      let i = 0; while (i + 1 < k.times.length && k.times[i + 1] <= t) i++;
      const j = Math.min(i + 1, k.times.length - 1), size = k.w * k.h;
      const put = (slot, n) => { if (this.cur[slot] !== n) { this.glass.setMask(slot, k.data.subarray(n * size, (n + 1) * size), k.w, k.h); this.cur[slot] = n; } };
      put(i & 1, i); if (j !== i) put(j & 1, j);
      const f = j === i ? 0 : Math.min(1, (t - k.times[i]) / (k.times[j] - k.times[i]));
      this.glass.mix = (i & 1) ? 1 - f : f;
      if (j === i) this.glass.mix = i & 1;
    }
    close() { this.dead = true; this.wake?.(); if (this.v) { this.v.pause(); URL.revokeObjectURL(this.v.src); this.v.removeAttribute("src"); this.v = null; } this.d?.close(); this.d = null; }
  }
  window.Media = { add, remove, subject, findSubject, Player, thumb: id => get("t:" + id), old: () => get("photo"), dropOld: () => del("photo") };
})();
