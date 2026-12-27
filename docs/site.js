(() => {
  const $ = id => document.getElementById(id), root = document.documentElement, still = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const LOOKS = [
    ["Лагуна", "#0b2648", "#05152b", "#1d7ea3", "#8cd6f0"],
    ["Лёд", "#16344a", "#123247", "#5fa9cf", "#e4f7ff"],
    ["Изумруд", "#06251f", "#052019", "#11755a", "#9af0b8"],
    ["Графит", "#14181c", "#0b0e11", "#4a5862", "#dfeaf0"],
    ["Золото", "#2c2008", "#1c1405", "#a07a1c", "#ffe49a"],
    ["Фиолет", "#1c1040", "#130a2c", "#6a34c8", "#d9b8ff"],
    ["Роза", "#34102a", "#220a1b", "#a82c74", "#ffb8dc"],
    ["Алый", "#300a12", "#1e060b", "#a82234", "#ffb0a8"]
  ];
  const palette = l => ({ Base: hexColor(l[1]), Deep: hexColor(l[2]), Bright: hexColor(l[3]), Glow: hexColor(l[4]) });
  let want = palette(LOOKS[0]); const colors = structuredClone(want);
  let touched = performance.now(), best = 16.7; // когда последний раз двигали мышь или листали, и самый короткий такт монитора
  for (const k of ["pointermove", "pointerdown", "scroll", "keydown"]) addEventListener(k, () => { touched = performance.now(); }, { passive: true });
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, on: false, down: false };

  // ---------- одна стеклянная сцена: картинка, буквы и капля ----------
  // Считает кадры, только пока её видно. На слабой видеокарте сама снижает чёткость.
  class Stage {
    constructor(canvas, opts) {
      Object.assign(this, { canvas, glass: null, seen: false, raf: 0, last: 0, tilt: [0, 0], dpr: Math.min(devicePixelRatio || 1, 1.5), slow: 0, beat: 8, step: 1, skip: 0, tick: 0, drop: null }, opts);
      this.shapes = new Float32Array(SHAPES * 4).fill(-9999); this.radii = new Float32Array(SHAPES).fill(1); this.clock = new Float32Array(4);
      for (let i = 0; i < SHAPES; i++) this.shapes[i * 4 + 2] = this.shapes[i * 4 + 3] = 1;
      canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.glass = null; this.show(false); });
      canvas.addEventListener("webglcontextrestored", () => this.start());
      new ResizeObserver(() => this.layout()).observe(canvas);
      new IntersectionObserver(e => { this.seen = e.at(-1).isIntersecting; if (this.seen && !this.glass && !this.failed) this.start(); this.last = this.tick = 0; this.wake(); }, { rootMargin: "60px" }).observe(canvas);
      document.addEventListener("visibilitychange", () => { this.last = this.tick = 0; this.wake(); });
    }
    async start() {
      if (this.busy) return; this.busy = true;
      try { await this.prepare?.(); const g = await Glass.create(this.canvas, this.scene); this.setup(g); this.glass = g; this.layout(); this.show(true); this.wake(); }
      catch (e) { this.failed = true; this.glass = null; this.show(false); console.warn(e); }
      this.busy = false;
    }
    write(text, size, x, y, spacing) {
      const w = Math.min(this.w, size * 3.9), h = size * 1.5, key = [text, w, size, this.dpr].join();
      this.clock.set([x, y, w / 2, h / 2]);
      if (key === this.made) return; this.made = key;
      const f = textField(text, w, h, `700 ${size}px Inter, "Segoe UI", sans-serif`, 1, spacing);
      this.glass.setDigits(0, f.data, f.w, f.h);
    }
    pill(slot, el, box) { const r = el.getBoundingClientRect(), i = slot * 4; this.shapes[i] = r.left - box.left + r.width / 2; this.shapes[i + 1] = r.top - box.top + r.height / 2; this.shapes[i + 2] = r.width / 2; this.shapes[i + 3] = r.height / 2; this.radii[slot] = r.height / 2; }
    layout() {
      if (!this.glass) return;
      const b = this.canvas.getBoundingClientRect(); if (!b.width) return;
      this.w = Math.round(b.width); this.h = Math.round(b.height);
      this.glass.resize(this.w, this.h, this.dpr); this.draw(0, b);
    }
    // Капля тянется за курсором на пружине и вытягивается в сторону движения.
    // Пока курсора нет (телефон), плавает сама.
    follow(dt, box, now, home) {
      const live = mouse.on && mouse.y - box.top > 0 && mouse.y - box.top < box.height;
      const tx = live ? mouse.x - box.left : home[0] + Math.sin(now * .00053) * home[2], ty = live ? mouse.y - box.top : home[1] + Math.sin(now * .00083 + 1) * home[3];
      const d = this.drop ||= { x: tx, y: ty, vx: 0, vy: 0, r: 0 }, n = Math.max(1, Math.ceil(dt / .008)), s = dt / n;
      for (let i = 0; i < n; i++) { d.vx += ((tx - d.x) * 90 - d.vx * 15) * s; d.vy += ((ty - d.y) * 90 - d.vy * 15) * s; d.x += d.vx * s; d.y += d.vy * s; }
      d.r += ((live && mouse.down ? 1.5 : 1) - d.r) * Math.min(1, dt * 10);
      const base = clamp(this.w * .03, 24, 44) * d.r, kx = clamp(Math.abs(d.vx) / 2600, 0, .4), ky = clamp(Math.abs(d.vy) / 2600, 0, .4);
      const w = base * (1 + kx - ky * .5), h = base * (1 + ky - kx * .5);
      this.shapes.set([d.x, d.y, w, h], 4); this.radii[1] = Math.min(w, h);
    }
    draw(dt, box) {
      const now = performance.now(), aim = mouse.on ? [mouse.x / innerWidth - .5, .5 - mouse.y / innerHeight] : [Math.sin(now * .0004) * .25, 0];
      if (dt) for (const i of [0, 1]) this.tilt[i] += (aim[i] - this.tilt[i]) * Math.min(1, dt * 3);
      const t = this.tilt;
      this.glass.draw({ time: 40, colors, shapes: this.shapes, radii: this.radii, clock: this.clock, morph: 0, tilt: t, light: [-.55 + t[0] * 1.5, -1 - t[1] * .7], tint: colors.Glow.map(x => .7 + .3 * x), depth: 0, zoom: 1, pan: [0, 0], dim: 0, frost: .94, clear: 0, solid: 0, ink: [.97, .98, 1], grow: 0, ...this.look(dt, box, now) });
    }
    frame(now) {
      this.raf = 0; if (!this.glass) return;
      // Идём в такт монитору: 60, 144 или 165 Гц. Реже рисуем только через целое число тактов,
      // иначе движение дёргается. Когда никто ничего не трогает, хватает примерно 60 кадров.
      const beat = this.tick ? now - this.tick : this.beat; this.tick = now;
      if (beat > 2 && beat < 40) this.beat += (Math.min(beat, this.beat * 1.5) - this.beat) * .08;
      const calm = now - touched > 2500 ? Math.max(1, Math.round(15 / this.beat)) : 1;
      if (++this.skip < Math.max(this.step, calm)) return this.wake();
      const due = this.skip * best; this.skip = 0;
      const gap = this.last ? now - this.last : 16; this.last = now;
      const dt = still.matches ? 0 : Math.min(.05, gap / 1000);
      if (beat > 2) best = Math.min(best * 1.0005, Math.max(4, beat));
      this.slow = clamp(this.slow + (gap > due * 1.6 && gap < 200 ? 1 : -.4), 0, 30);
      if (this.slow >= 30) { // видеокарта не успевает: сначала чуть мягче картинка, потом каждый второй такт
        this.slow = 0;
        if (this.dpr > .75) { this.dpr = Math.max(.75, this.dpr * .75); this.layout(); }
        else if (best * this.step < 15) this.step++;
        else if (this.dpr > .5) { this.dpr = .5; this.layout(); }
      }
      this.draw(dt, this.canvas.getBoundingClientRect());
      if (!still.matches) this.wake();
    }
    wake() { if (this.glass && !this.raf && this.seen && !document.hidden) this.raf = requestAnimationFrame(t => this.frame(t)); }
  }

  // ---------- шапка ----------
  let time = 40, born = 0, scrolled = scrollY, rush = 0;
  const hero = new Stage($("gl"), {
    scene: "folds",
    prepare: () => document.fonts.load("700 100px Inter", "Affiqs").catch(() => { }),
    setup(g) { this.made = ""; born = 0; g.setScene("folds"); },
    show: on => root.classList.toggle("on", on),
    look(dt, box, now) {
      const n = $("name").getBoundingClientRect(), size = parseFloat(getComputedStyle($("name")).fontSize), cx = n.left - box.left + n.width / 2, cy = n.top - box.top + n.height / 2;
      this.write("Affiqs", size, cx, cy, "-0.045em");
      this.pill(0, $("get"), box); this.pill(3, $("git"), box); this.pill(2, $("mac"), box);
      const pull = scrollY - scrolled; scrolled = scrollY;
      if (dt) rush += (clamp(pull / dt / 2400, -3, 3) - rush) * (1 - Math.exp(-dt * 7.5)); time += dt * (1 + Math.abs(rush) * 5); // от прокрутки волны разгоняются
      for (const k in want) for (let i = 0; i < 3; i++) colors[k][i] += (want[k][i] - colors[k][i]) * (dt ? Math.min(1, dt * 5) : 1);
      if (dt) this.follow(dt, box, now, [cx, cy + size * .1, size * 1.35, size * .55]);
      born = dt ? Math.min(1, born + dt / 1.3) : 1; // буквы вырастают из капель
      return { time, grow: (1 - ease(born)) * size * .16 };
    }
  });

  // ---------- космонавт ----------
  const load = async src => createImageBitmap(await (await fetch(src)).blob());
  const space = new Stage($("gl2"), {
    async prepare() { [this.pic, this.cutout] = await Promise.all([load("space.jpg"), load("space-cut.jpg"), document.fonts.load("700 100px Inter", "0123456789:")]); },
    setup(g) {
      this.made = ""; g.setPhoto(this.pic, this.pic.width, this.pic.height);
      const m = this.cutout, c = document.createElement("canvas"); c.width = m.width; c.height = m.height;
      const x = c.getContext("2d"); x.drawImage(m, 0, 0);
      const px = x.getImageData(0, 0, m.width, m.height).data, mask = new Uint8Array(m.width * m.height);
      for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4];
      g.setMask(0, mask, m.width, m.height); g.setMask(1, mask, m.width, m.height); g.cut = true;
    },
    show: on => $("space").classList.toggle("live", on),
    look(dt, box, now) {
      const r = $("space").getBoundingClientRect(), p = still.matches ? .7 : clamp(-r.top / Math.max(1, r.height - innerHeight));
      const size = Math.min(this.w * .27, this.h * .36), d = new Date(), y = this.h * (this.w < 700 ? .3 : .27);
      this.write(d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"), size, this.w / 2, y, "-0.035em");
      if (dt) this.follow(dt, box, now, [this.w / 2, y, size, size * .4]);
      return { depth: ease((p - .12) / .33), clear: 1, zoom: 1 + ease(p) * .28, pan: [0, -.55 * ease(p)], tilt: this.tilt.map(x => x * 4) };
    }
  });

  // Космонавта готовим заранее, пока страница свободна, чтобы прокрутка на нём не спотыкалась.
  (window.requestIdleCallback || (f => setTimeout(f, 1200)))(() => setTimeout(() => { if (!space.glass && !space.failed) space.start(); }, 900));

  // ---------- окно браузера выпрямляется, пока листаешь, и слушается курсора ----------
  const shot = $("shot"), pose = { rx: 0, ry: 0, s: 1 }; let shotRaf = 0, shotAt = 0, hover = [0, 0];
  function moveShot(now) {
    shotRaf = 0; if (still.matches) return;
    const part = 1 - Math.exp(-Math.min(50, shotAt ? now - shotAt : 8) / 110); shotAt = now;
    const r = shot.getBoundingClientRect(), p = ease((innerHeight - r.top) / (innerHeight * .85));
    const to = { rx: (1 - p) * 34 - hover[1] * 7, ry: hover[0] * 9, s: .9 + .1 * p }; let gap = 0;
    for (const k in to) { const d = to[k] - pose[k]; gap = Math.max(gap, Math.abs(d)); pose[k] += d * part; }
    shot.style.setProperty("--rx", pose.rx.toFixed(3) + "deg"); shot.style.setProperty("--ry", pose.ry.toFixed(3) + "deg"); shot.style.setProperty("--s", pose.s.toFixed(4));
    if (gap > .002) shotRaf = requestAnimationFrame(moveShot); else shotAt = 0;
  }
  const stirShot = () => { shotRaf ||= requestAnimationFrame(moveShot); };
  shot.addEventListener("pointermove", e => { if (e.pointerType === "touch") return; const r = shot.getBoundingClientRect(); hover = [(e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5]; stirShot(); });
  shot.addEventListener("pointerleave", () => { hover = [0, 0]; stirShot(); });
  addEventListener("scroll", stirShot, { passive: true }); addEventListener("resize", stirShot); stirShot();

  // ---------- свет под курсором на карточках ----------
  const cards = [...$("facts").children]; let glow = null, glowRaf = 0;
  function moveGlow() { // сначала меряем все карточки, потом красим только те, куда достаёт свет
    glowRaf = 0; const at = glow, rects = at && cards.map(c => c.getBoundingClientRect());
    cards.forEach((c, i) => {
      const r = rects?.[i], near = r && at[0] > r.left - 420 && at[0] < r.right + 420 && at[1] > r.top - 420 && at[1] < r.bottom + 420;
      if (near) { c.style.setProperty("--x", at[0] - r.left + "px"); c.style.setProperty("--y", at[1] - r.top + "px"); c.lit = true; }
      else if (c.lit) { c.style.removeProperty("--x"); c.style.removeProperty("--y"); c.lit = false; }
    });
  }
  $("facts").addEventListener("pointermove", e => { if (e.pointerType === "touch") return; glow = [e.clientX, e.clientY]; glowRaf ||= requestAnimationFrame(moveGlow); }, { passive: true });
  $("facts").addEventListener("pointerleave", () => { glow = null; glowRaf ||= requestAnimationFrame(moveGlow); });

  addEventListener("pointermove", e => { if (e.pointerType !== "touch") { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; } }, { passive: true });
  addEventListener("pointerdown", () => { mouse.down = true; }); for (const k of ["pointerup", "pointercancel", "blur"]) addEventListener(k, () => { mouse.down = false; });
  root.addEventListener("pointerleave", () => { mouse.on = false; });

  // ---------- цвета ----------
  LOOKS.forEach((l, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.title = l[0]; b.setAttribute("aria-label", l[0]); b.setAttribute("aria-pressed", i === 0);
    b.style.background = `linear-gradient(145deg, ${l[4]}, ${l[3]} 45%, ${l[2]})`;
    b.onclick = () => {
      want = palette(l); root.style.setProperty("--deep", l[2]); root.style.setProperty("--glow", l[4]);
      for (const x of $("dots").children) x.setAttribute("aria-pressed", x === b);
      hero.wake();
    };
    $("dots").append(b);
  });

  if (/Mac/.test(navigator.platform) && !navigator.maxTouchPoints) $("mac").style.order = -1;

  // ---------- версии берутся со страницы проекта ----------
  fetch("https://api.github.com/repos/Killoden/affiqs/releases?per_page=10").then(r => r.ok ? r.json() : []).then(list => {
    list = list.filter(r => !r.draft && !r.prerelease); if (!list.length) return;
    const file = list[0].assets.find(a => a.name === "Affiqs-Setup-x64.exe");
    // версия для Mac собирается дольше, поэтому берём самую свежую из готовых
    const mac = list.map(r => name => r.assets.find(a => a.name === name)?.browser_download_url).find(get => get("Affiqs-Mac-Apple.dmg"));
    if (mac) {
      const m = $("mac"); m.href = mac("Affiqs-Mac-Apple.dmg");
      for (const a of document.querySelectorAll("a[href$=\"Affiqs-Mac-Intel.dmg\"]")) a.href = mac("Affiqs-Mac-Intel.dmg") || a.href;
      m.textContent = "Скачать для Mac"; m.classList.remove("soon"); m.removeAttribute("aria-disabled");
      for (const id of ["macnote", "macsetup"]) $(id).hidden = false;
    }
    if (file) $("size").textContent = `, ${Math.round(file.size / 1048576)} МБ`;
    $("log").replaceChildren(...list.map(r => {
      const a = document.createElement("article"), h = document.createElement("h3"), t = document.createElement("time"), p = document.createElement("p");
      h.textContent = r.tag_name.replace(/^v/, ""); t.dateTime = r.published_at;
      t.textContent = new Date(r.published_at).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
      h.append(t); p.textContent = r.body || ""; a.append(h, p); return a;
    }));
  }).catch(() => { });
})();
