(() => {
  const $ = id => document.getElementById(id);
  const clockEl = $("clock"), dateEl = $("date"), dock = $("dock"), search = $("search"), q = $("q"), look = $("look"), box = $("frame"), panel = $("panel"), tip = $("tip"), file = $("file"), pages = $("pages");
  const LOOKS = [
    { id: "ocean", name: "Океан", Base: "#0a2a3d", Deep: "#06222f", Bright: "#12718f", Glow: "#6fe6dc" },
    { id: "ice", name: "Лёд", Base: "#16344a", Deep: "#123247", Bright: "#5fa9cf", Glow: "#e4f7ff" },
    { id: "emerald", name: "Изумруд", Base: "#06251f", Deep: "#052019", Bright: "#11755a", Glow: "#9af0b8" },
    { id: "graphite", name: "Графит", Base: "#14181c", Deep: "#0b0e11", Bright: "#4a5862", Glow: "#dfeaf0" },
    { id: "gold", name: "Золото", Base: "#2c2008", Deep: "#1c1405", Bright: "#a07a1c", Glow: "#ffe49a" },
    { id: "ember", name: "Закат", Base: "#2b1610", Deep: "#1c0d0a", Bright: "#b4512a", Glow: "#ffd08a" },
    { id: "violet", name: "Фиолет", Base: "#1c1040", Deep: "#130a2c", Bright: "#6a34c8", Glow: "#d9b8ff" },
    { id: "rose", name: "Роза", Base: "#34102a", Deep: "#220a1b", Bright: "#a82c74", Glow: "#ffb8dc" },
    { id: "crimson", name: "Алый", Base: "#300a12", Deep: "#1e060b", Bright: "#a82234", Glow: "#ffb0a8" }
  ];
  const SCENES = [["folds", "Складки"], ["glow", "Сияние"], ["peaks", "Горы"], ["planet", "Планета"]];
  const FONTS = [
    ["inter", "Inter", "700", 'Inter, "Segoe UI Variable Display", sans-serif', "-0.035em"],
    ["thin", "Тонкий", "300", 'Inter, "Segoe UI Variable Display", sans-serif', "-0.04em"],
    ["heavy", "Плотный", "900", 'Inter, "Segoe UI Variable Display", sans-serif', "-0.045em"],
    ["tech", "Техно", "600", 'Bahnschrift, "Segoe UI", sans-serif', "-0.01em"],
    ["serif", "Книжный", "700", '"New York", Cambria, Georgia, serif', "-0.03em", .008],
    ["mono", "Моно", "700", 'Consolas, "Cascadia Mono", monospace', "-0.06em", .045]
  ];

  // ---------- настройки ----------
  const CAP = .727, TALL = 3.2; // высота цифры в долях шрифта и предел растягивания
  const DEFAULTS = {
    color: "theme", own: { h: 205, s: 70, l: 50 }, scene: "folds", media: null, library: [], pause: true,
    clock: { show: true, date: true, h12: false, dot: false, font: "inter", style: "glass", size: 1, tall: 1, x: .5, y: .325, ink: "#ffd08a", label: "" },
    search: "under", searchSize: 1, dock: true, dockSize: 1, dockGlass: true, shape: "soft", frost: .94, speed: 1, custom: null, sites: null
  };
  const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
  const read = () => {
    let c = {}; try { c = JSON.parse(store("cfg")) || {}; } catch {}
    return { ...DEFAULTS, ...c, own: { ...DEFAULTS.own, ...c.own }, clock: { ...DEFAULTS.clock, ...c.clock }, library: c.library || [] };
  };
  let cfg = read();
  const save = () => store("cfg", JSON.stringify(cfg));
  const media = () => cfg.media ? cfg.library.find(m => m.id === cfg.media) || null : null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- пружины ----------
  class Spring {
    constructor(x, k = 260, c = 22) { this.x = this.to = x; this.v = 0; this.k = k; this.c = c; }
    step(dt) {
      if (reduced) { this.x = this.to; this.v = 0; return false; }
      this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt;
      this.x += this.v * dt;
      if (Math.abs(this.v) < .004 && Math.abs(this.to - this.x) < .002) { this.x = this.to; this.v = 0; return false; }
      return true;
    }
  }
  const S = {
    bx: new Spring(0, 420, 30), by: new Spring(0, 420, 30), bs: new Spring(0, 380, 25),
    search: new Spring(1, 340, 19), panel: new Spring(0, 250, 22), look: new Spring(1, 420, 18),
    tx: new Spring(0, 46, 13), ty: new Spring(0, 46, 13), morph: new Spring(0, 60, 15.5), live: new Spring(1, 14, 7.5),
    depth: new Spring(0, 420, 40), zoom: new Spring(1, 200, 26), px: new Spring(0, 200, 26), py: new Spring(0, 200, 26), dim: new Spring(0, 120, 20), solid: new Spring(0, 120, 20)
  };

  // ---------- состояние ----------
  let W = 0, H = 0, L = {}, glass = null, slot = 0, shown = "", time = 40 + Math.random() * 200;
  let pointer = { x: -1e4, y: -1e4 }, over = -1, lastInput = performance.now(), last = 0, drawn = 0, raf = 0, colors, want, ready = false, fresh = true;
  let player = null;
  const shapes = new Float32Array(SHAPES * 4), radii = new Float32Array(SHAPES), clockRect = new Float32Array(4);

  // ---------- док ----------
  const icons = [];
  const sites = () => cfg.sites || window.SITES || [];
  const favicon = url => "/_favicon/?pageUrl=" + encodeURIComponent(url) + "&size=64";
  // Для незнакомого сайта Chromium отдаёт серый глобус. Узнаём его, чтобы показать букву.
  const pixels = i => { const x = new OffscreenCanvas(16, 16).getContext("2d"); x.drawImage(i, 0, 0, 16, 16); return x.getImageData(0, 0, 16, 16).data.join(); };
  const globe = new Promise(done => { const i = new Image(); i.onload = () => { try { done(pixels(i)); } catch { done(""); } }; i.onerror = () => done(""); i.src = favicon("https://nothing.invalid/"); });
  function letter(name, url) {
    let h = 0; for (const c of url) h = (h * 31 + c.charCodeAt(0)) % 360;
    const s = document.createElement("span"); s.className = "letter"; s.textContent = (name || "?").trim()[0].toUpperCase(); s.style.setProperty("--h", h);
    return s;
  }
  function face(s) { // картинка из набора, иначе значок сайта, иначе буква
    if (s.icon) { const i = new Image(); i.src = "icons/" + s.icon; i.alt = ""; i.draggable = false; return i; }
    const box = letter(s.name, s.url), i = new Image(); i.alt = ""; i.draggable = false; i.className = "fav";
    i.onload = async () => { const blank = await globe; let mine = null; try { mine = pixels(i); } catch {} if (i.naturalWidth >= 24 && mine !== blank) { box.textContent = ""; box.append(i); box.classList.add("has"); } };
    i.src = favicon(s.url);
    return box;
  }
  function buildDock() {
    dock.replaceChildren(); icons.length = 0; over = -1;
    sites().forEach((s, i) => {
      const a = document.createElement("a");
      a.href = s.url; a.setAttribute("aria-label", s.name); a.draggable = false;
      a.append(face(s)); dock.append(a);
      a.addEventListener("pointerdown", () => { icons[i].press.to = .86; wake(); });
      a.addEventListener("focus", () => { if (a.matches(":focus-visible")) { over = i; wake(); } });
      a.addEventListener("blur", () => { if (over === i) { over = -1; wake(); } });
      icons.push({ a, size: new Spring(1, 300, 24), press: new Spring(1, 520, 17), name: s.name });
    });
  }
  addEventListener("pointerup", () => { icons.forEach(i => i.press.to = 1); S.look.to = 1; wake(); });

  // ---------- раскладка ----------
  // quick: размер ещё тянут мышкой, цифры пересчитаем, когда рука остановится
  let redraw = 0;
  function layout(quick) {
    W = document.documentElement.clientWidth; H = document.documentElement.clientHeight;
    if (!W || !H) return;
    const n = icons.length, k = Math.min(cfg.dockSize, (W - 48) / (n * 74 + 30), H / 560 * cfg.dockSize), c = cfg.clock, docked = cfg.dock && n;
    L = { k, icon: 58 * k, gap: 16 * k, pad: 15 * k };
    L.dockH = L.icon + L.pad * 2;
    L.dockY = H - Math.max(18, H * .045) - L.dockH / 2;
    L.font = Math.round(Math.max(60, Math.min(W * .19, H * .30, 250)) * c.size);
    const bottom = docked ? L.dockY - L.dockH / 2 : H - Math.max(18, H * .045) + 24;
    // Верх часов стоит на месте, тянутся они вниз и упираются в поиск или иконки.
    const top = Math.round(Math.max(L.font * .42 + (c.date ? 78 : 30), H * (media()?.y ?? c.y)));
    const grow = Math.min(L.font * CAP * (clamp(c.tall, 1, TALL) - 1), Math.max(0, bottom - (cfg.search === "hide" ? 26 : 112) - top - L.font * CAP / 2));
    L.tall = 1 + grow / (L.font * CAP); if (L.tall < 1.18) L.tall = 1; L.clockY = Math.round(top + grow / 2);
    L.clockH = Math.round(L.font * (1.15 - CAP) + L.font * CAP * L.tall); L.clockW = Math.round(Math.min(W, L.font * 3.3));
    L.searchW = Math.min(600 * cfg.searchSize, W - 64); L.searchH = 58;
    L.searchY = Math.round(cfg.search === "bottom" ? bottom - 60 : Math.min(c.show ? top + grow + L.font * .575 + Math.max(38, H * .07) : H * .42, bottom - 60));
    L.lookX = W - 42; L.lookY = H - Math.max(18, H * .045) - 23;
    L.panelW = Math.min(364, W - 38); L.panelH = Math.min(640, H - 70 - Math.max(18, H * .045));
    document.body.style.setProperty("--clock", `${c.show ? 1 : 0}`);
    dateEl.style.cssText = `top:${top - L.font * .36 - 46}px;font-size:${Math.max(17, Math.round(L.font * .105))}px`;
    dateEl.hidden = !c.date; clockEl.hidden = !c.show; search.hidden = cfg.search === "hide"; dock.hidden = !docked;
    if (!c.show) dateEl.style.top = `${Math.round(H * .3)}px`;
    clockEl.style.cssText = `top:${L.clockY - L.font * .6}px;font-size:${L.font}px;line-height:1.2;transform:scaleY(${L.tall})`;
    const half = Math.min(.5, (ink() / 2 + 24) / W), x = Math.round(clamp(c.x, half, 1 - half) * W);
    dateEl.style.left = clockEl.style.left = `${x - W / 2}px`; dateEl.style.right = clockEl.style.right = `${W / 2 - x}px`;
    document.body.style.setProperty("--icon", { soft: "24%", round: "50%", square: "10%" }[cfg.shape] || "24%");
    L.x = x; L.ink = ink(); L.cap = L.font * CAP * L.tall; box.hidden = !c.show;
    box.style.cssText = `left:${L.x - L.ink / 2 - 24}px;top:${L.clockY - L.cap / 2 - 11}px;width:${L.ink + 48}px;height:${L.cap + 33}px`;
    search.style.cssText = `left:${(W - L.searchW) / 2}px;top:${L.searchY - L.searchH / 2}px;width:${L.searchW}px;height:${L.searchH}px`;
    look.style.cssText = `left:${L.lookX - 23}px;top:${L.lookY - 23}px;width:46px;height:46px`;
    icons.forEach(i => { i.a.style.width = i.a.style.height = L.icon + "px"; });
    clockRect.set([L.x, c.show ? L.clockY : -9999, L.clockW / 2, L.clockH / 2]);
    panel.style.cssText = `right:${W - L.lookX - 23}px;bottom:${H - L.lookY - 23}px;width:${L.panelW}px;height:${L.panelH}px`;
    fresh = true;
    if (glass) { glass.resize(W, H, Math.min(devicePixelRatio || 1, 2)); clearTimeout(redraw); if (quick === "live") digits(true, true); if (quick) redraw = setTimeout(() => digits(true), 90); else digits(true); }
    wake();
  }

  // ---------- часы ----------
  let made = "", swap = 0, shift = 0, set = null;
  const clockText = d => timeText(d).replace(":", cfg.clock.dot ? "." : ":");
  const timeText = d => cfg.clock.h12 ? `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}` : d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const font = () => FONTS.find(f => f[0] === cfg.clock.font) || FONTS[0];
  const meter = new OffscreenCanvas(1, 1).getContext("2d");
  function ink() {
    const [, , weight, family, spacing] = font(); meter.font = `${weight} ${L.font}px ${family}`; meter.letterSpacing = spacing; meter.textAlign = "center";
    const m = meter.measureText(clockText(new Date())); return m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  }
  // draft: набросок в низком разрешении, пока часы тянут мышкой
  function digits(now, draft) {
    const d = new Date(), t = clockText(d);
    dateEl.textContent = cfg.clock.label.trim() || d.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
    if (t === shown && !now) return;
    shown = t; clockEl.textContent = t; clockEl.dateTime = t;
    if (!glass) return;
    const key = [t, cfg.clock.font, L.font, L.clockW, L.clockH, devicePixelRatio, L.tall, !!draft].join();
    if (now && key === made) return;
    made = key;
    const [, , weight, family, spacing, low] = font(), at = w => `${w} ${L.font}px ${family}`;
    const soft = Math.min(1, (L.tall - 1) / .35), thin = !low ? "stretchy" : low < 1 ? low * L.font * soft : at(Math.round(weight - (weight - low) * soft));
    const fine = Math.min(1.25, devicePixelRatio || 1, Math.sqrt(5e5 / (L.clockW * L.clockH)));
    const f = textField(t, L.clockW, L.clockH, at(weight), draft ? Math.min(.5, fine) : fine, spacing, L.tall, thin);
    const same = set && set.t.length === t.length ? [...t].findIndex((c, i) => c !== set.t[i]) : 0;
    swap = same > 0 ? (set.edges[same] + f.edges[same]) / 2 : -1e4; const step = set ? f.from - set.from : 0; set = { t, edges: f.edges, from: f.from };
    fresh = true;
    if (now) { glass.setDigits(slot, f.data, f.w, f.h); S.morph.x = S.morph.to = slot; S.morph.v = 0; }
    else { slot = 1 - slot; glass.setDigits(slot, f.data, f.w, f.h); S.morph.to = slot; shift = slot ? step : -step; wake(); }
  }
  function tick() { if (!document.hidden) digits(false); setTimeout(tick, 60000 - Date.now() % 60000 + 30); }

  // ---------- кадр ----------
  function frame(now) {
    raf = 0;
    if (document.hidden || !ready || !W) return;
    const quiet = now - lastInput;
    const awake = quiet < 25000 && !reduced;
    S.live.to = awake ? 1 : 0;
    const dt = Math.min(.05, (now - (last || now)) / 1000 || .016); last = now;
    let moving = false;
    for (let r = dt; r > 0; r -= 1 / 240) {
      const h = Math.min(r, 1 / 240);
      let m = false;
      for (const s of Object.values(S)) m = s.step(h) || m;
      for (const i of icons) { m = i.size.step(h) || m; m = i.press.step(h) || m; }
      moving = m;
    }
    const still = !!player; // над своей картинкой обои не считаются, рисуем только перемены
    if (!still) time += dt * Math.max(0, S.live.x) * cfg.speed;
    if (blend(dt)) moving = true;
    place();
    // Пока что-то пружинит, рисуем каждый кадр; спокойные обои хватает рисовать 30 раз в секунду.
    if (moving || fresh || (!still && now - drawn > 31)) { drawn = now; fresh = false; render(); }
    if (moving || (!still && S.live.x > .002)) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  // Цвета перетекают, а не щёлкают.
  function blend(dt) {
    if (!want) return false;
    if (!colors) { colors = structuredClone(want); return false; }
    let gap = 0; const k = reduced ? 1 : 1 - Math.exp(-dt * 7);
    for (const n in want) for (let i = 0; i < 3; i++) { const d = want[n][i] - colors[n][i]; gap = Math.max(gap, Math.abs(d)); colors[n][i] += d * k; }
    if (gap < .002) { colors = structuredClone(want); return false; }
    return true;
  }
  function wake() { if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
  function input() { lastInput = performance.now(); wake(); }

  function place() {
    // увеличение иконок рядом с курсором
    const near = over >= 0 || (Math.abs(pointer.y - L.dockY) < L.dockH * .62);
    const rest = icons.length * (L.icon + L.gap) - L.gap;
    icons.forEach((ic, i) => {
      const cx = W / 2 - rest / 2 + L.icon / 2 + i * (L.icon + L.gap);
      const dx = (pointer.x - cx) / (L.icon * 1.35);
      ic.size.to = near && Math.abs(pointer.x - W / 2) < rest / 2 + L.pad * 2 ? 1 + .30 * Math.exp(-dx * dx) : (over === i ? 1.3 : 1);
    });
    const width = icons.reduce((a, i) => a + L.icon * i.size.x, 0) + L.gap * (icons.length - 1);
    let x = W / 2 - width / 2;
    icons.forEach((ic, i) => {
      const w = L.icon * ic.size.x, up = (ic.size.x - 1) * L.icon * .62;
      ic.cx = x + w / 2; ic.cy = L.dockY - up;
      ic.a.style.transform = `translate(${ic.cx - L.icon / 2}px,${ic.cy - L.icon / 2}px) scale(${ic.size.x * ic.press.x})`;
      x += w + L.gap;
    });
    const hot = icons[over];
    S.bs.to = hot ? 1 : 0;
    if (hot) {
      if (S.bs.x < .05) { S.bx.x = hot.cx; S.by.x = L.dockY; S.bx.v = S.by.v = 0; }
      S.bx.to = hot.cx; S.by.to = hot.cy - 3;
      tip.textContent = hot.name;
    }
    tip.style.opacity = hot ? 1 : 0;
    tip.style.transform = `translate(${S.bx.x}px,${S.by.x - L.icon * .5 * 1.3 - 40}px) translateX(-50%)`;
    const set = (i, cx, cy, hx, hy, r) => { shapes.set([cx, cy, hx, hy], i * 4); radii[i] = r; };
    if (icons.length && cfg.dock && cfg.dockGlass) set(0, W / 2, L.dockY, width / 2 + L.pad, L.dockH / 2, 30 * L.k);
    else set(0, -9999, -9999, 1, 1, 1);
    const b = cfg.dock && cfg.dockGlass ? Math.max(0, S.bs.x) * L.icon * .82 : 0;
    set(1, S.bx.x, S.by.x, b, b, b * .52);
    const sc = S.search.x;
    if (cfg.search === "hide") set(2, -9999, -9999, 1, 1, 1);
    else set(2, W / 2, L.searchY, L.searchW / 2 * sc, L.searchH / 2 * (2 - sc) * (sc > 1 ? sc * sc : 1), L.searchH / 2 * (2 - sc));
    // кнопка обоев растягивается в панель
    const p = S.panel.x, mix = (a, b) => Math.max(20, a + (b - a) * p);
    const pw = mix(23, L.panelW / 2) * S.look.x, ph = mix(23, L.panelH / 2) * S.look.x, edge = 23 * S.look.x;
    set(3, L.lookX + 23 - Math.max(pw, edge) - (23 - edge), L.lookY + 23 - Math.max(ph, edge) - (23 - edge), pw, ph, Math.min(pw, ph, 23 + 9 * Math.max(0, p)));
    set(4, -999, -999, 0, 0, 0);
    look.style.opacity = Math.max(0, 1 - p * 2.2);
  }

  const CLEAR = .5; // насколько цифры видны сквозь персонажа
  function render() {
    if (!glass) return;
    const nx = (pointer.x > -1e3 ? pointer.x / W - .5 : 0), ny = (pointer.y > -1e3 ? pointer.y / H - .5 : 0), m = media();
    S.tx.to = nx; S.ty.to = ny;
    glass.draw({
      time, colors, shapes, radii, clock: clockRect,
      morph: S.morph.x, swap: L.x - L.clockW / 2 + swap, shift, tilt: [S.tx.x, -S.ty.x],
      light: [-.55 + S.tx.x * 1.5, -1 + S.ty.x * .7], tint: colors.Glow.map(x => .7 + .3 * x),
      depth: cfg.clock.show ? Math.max(0, Math.min(1, S.depth.x)) : (m?.soft ? 1 : 0),
      zoom: Math.max(1, S.zoom.x), pan: [S.px.x, S.py.x], dim: Math.max(0, S.dim.x), frost: cfg.frost, clear: cfg.clock.show ? m?.clear ?? CLEAR : 0,
      solid: Math.max(0, Math.min(1, S.solid.x)), ink: cfg.clock.style === "color" ? colors.Glow : cfg.clock.style === "own" ? hexColor(cfg.clock.ink) : [.97, .98, 1]
    });
  }

  // ---------- цвет ----------
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mixc = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
  function toHsl([r, g, b]) {
    const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m;
    if (!d) return [0, 0, l];
    const h = M === r ? (g - b) / d + (g < b ? 6 : 0) : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
  }
  function hsl(h, s, l) { const f = n => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; }
  // Из трёх цветов рамки Ardia собирает четыре цвета обоев.
  function fromStops(stops) {
    const c = stops.map(hexColor), by = c.map(toHsl);
    const dark = c[by.reduce((m, x, i) => x[2] < by[m][2] ? i : m, 0)], lit = c[by.reduce((m, x, i) => x[1] * x[2] > by[m][1] * by[m][2] ? i : m, 0)];
    const [h, s, l] = toHsl(lit);
    return { Base: mixc(dark, c[0], .35).map(x => x * .9), Deep: dark.map(x => x * .8), Bright: hsl(h, s, clamp(l * 1.18, .2, .55)), Glow: hsl(h, clamp(s * 1.05, 0, .95), clamp(.80 - s * .06, .7, .86)) };
  }
  function ownColors({ h, s, l }) {
    s /= 100; const k = .55 + l / 100 * .9;
    return { Base: hsl(h, s * .75, .10 * k), Deep: hsl(h, s * .8, .065 * k), Bright: hsl(h, s * .85, clamp(.36 * k)), Glow: hsl(h, s, clamp(.74 + .06 * k, 0, .92)) };
  }
  const LAGOON = "#0e3a78,#0a6a86,#071e3c";
  const themeStops = () => (document.documentElement.dataset.ardiaTheme || store("theme") || LAGOON).split(",").filter(x => /^#[0-9a-f]{6}$/i.test(x));
  function palette(id) {
    if (id === "own") return ownColors(cfg.own);
    if (id === "custom" && cfg.custom) return Object.fromEntries(Object.entries(cfg.custom).map(([k, v]) => [k, hexColor(v)]));
    const l = LOOKS.find(x => x.id === id);
    if (l) return Object.fromEntries(["Base", "Deep", "Bright", "Glow"].map(k => [k, hexColor(l[k])]));
    const s = themeStops(); return fromStops(s.length ? s : LAGOON.split(","));
  }
  const css = c => `rgb(${c.map(x => Math.round(clamp(x) * 255)).join(" ")})`;
  function recolor() {
    want = palette(cfg.color);
    document.documentElement.style.setProperty("--deep", css(want.Deep));
    document.documentElement.style.setProperty("--glow", css(want.Glow));
    wake();
  }
  // Ardia пишет цвета своей рамки сюда, как только меняется тема.
  new MutationObserver(() => {
    store("theme", document.documentElement.dataset.ardiaTheme || "");
    recolor(); if (S.panel.to) sync();
  }).observe(document.documentElement, { attributeFilter: ["data-ardia-theme"] });

  // ---------- фон ----------
  let turn = 0, hunting = null, note = "", loading = null, failed = false, away = false, stale = false;
  const playing = () => player?.play(!document.hidden && (!cfg.pause || !away));
  const styleOf = () => ({ glass: 0, frost: .5, white: 1, color: 1, own: 1 })[cfg.clock.style] ?? 0;
  function springs(jump) { // подвинуть картинку, глубину и цифры к выбранным значениям
    const m = media();
    S.zoom.to = m?.zoom ?? 1; S.px.to = m?.x ?? 0; S.py.to = m?.yy ?? 0; S.dim.to = m?.dim ?? .1; S.solid.to = styleOf();
    S.depth.to = m ? (m.depth !== false && player?.track ? 1 : 0) : 1;
    if (jump) for (const k of ["zoom", "px", "py", "dim", "solid", "depth"]) { S[k].x = S[k].to; S[k].v = 0; }
    glass?.setSoft(m?.soft || 0); fresh = true; wake();
  }
  async function background(first) {
    if (!glass) return;
    const mine = ++turn, m = media(), old = player;
    loading?.close(); loading = null; failed = false;
    if (!m) {
      old?.close(); player = null; glass.setPhoto(null); glass.setScene(cfg.scene); springs(first); return;
    }
    const p = new Media.Player(glass, m, () => { fresh = true; wake(); });
    old?.close(); player = null; glass.cut = false; loading = p;
    try { await p.open(); } catch (e) {
      console.warn("Фон не открылся:", e); p.close();
      // Выбор не трогаем: файл мог не успеть открыться. Пока показываем обои, при возврате на вкладку пробуем ещё раз.
      if (mine === turn && glass) { loading = null; failed = true; note = "Не получилось открыть этот файл"; glass.setPhoto(null); glass.setScene(cfg.scene); springs(first); sync(); }
      return;
    }
    if (mine !== turn || !glass) return p.close();
    loading = null; player = p; playing(); springs(first);
    await character(first);
  }
  async function character(first) { // персонаж из памяти, а если его ещё не искали, то поиск
    const p = player, m = media(), mine = turn;
    if (!p || p.track || !m || m.depth === false || m.found === false) return;
    const k = await Media.subject(m.id).catch(() => null);
    if (mine !== turn || p !== player) return;
    if (k) { p.setTrack(k); springs(first); } else hunt(m);
  }
  // Сколько цифр закроет персонаж, если поставить часы на высоту y.
  function covered(k, y, yy = media()?.yy ?? 0) {
    const [fx, fy] = glass.fit(media()?.zoom ?? 1), m = media(), hw = L.font * 1.25 / W, hh = L.font * .37 / H; let sum = 0, n = 0, top = 0; const part = [0, 0, 0, 0];
    for (let i = 0; i < 28; i++) for (let j = 0; j < 9; j++) {
      const a = (i + .5) / 14 - 1, b = j / 4 - 1;
      const u = (a * hw) * fx + .5 + (m?.x ?? 0) * (1 - fx) / 2, v = (y + b * hh - .5) * fy + .5 + yy * (1 - fy) / 2;
      const px = Math.min(k.w - 1, Math.max(0, u * k.w | 0)), py = Math.min(k.h - 1, Math.max(0, v * k.h | 0));
      if (k.data[py * k.w + px] > 128) { sum++; part[i / 7 | 0]++; top += j < 3; } n++;
    }
    // сколько закрыто всего, у самой закрытой цифры и сверху: время должно читаться
    return { all: sum / n, worst: Math.max(...part) / 63, top: top / 84 };
  }
  async function hunt(m) {
    if (hunting || document.hidden) return; // спрятанная вкладка не ищет, найдёт, когда её откроют
    hunting = { id: m.id, part: 0 }; sync();
    const removed = () => !cfg.library.some(x => x.id === m.id), gone = () => removed() || (media()?.id !== m.id);
    try {
      // Ищет только одна вкладка, остальные ждут и берут готовое.
      const k = await navigator.locks.request("hunt:" + m.id, async () => gone() ? null : await Media.subject(m.id).catch(() => null) || Media.findSubject(m, x => { hunting.part = x; status(); }, gone, removed));
      hunting = null; if (stale) refresh();
      const at = cfg.library.find(x => x.id === m.id);
      if (k && at) {
        let on = 0; const size = k.w * k.h; for (let i = 0; i < size; i += 7) on += k.data[i] > 128; on /= size / 7;
        at.found = on > .008 && on < .93;
        if (media()?.id === m.id && player && glass && at.found) {
          // Часы встают туда, где персонаж закрывает их слегка, как на айфоне.
          if (at.y === undefined && cfg.clock.show) {
            let best = null;
            const fy = glass.fit(1)[1]; let head = 0;
            for (let r = 0; r < k.h && !head; r++) { let n = 0; for (let c = 0; c < k.w; c += 3) n += k.data[r * k.w + c] > 128; if (n * 3 > k.w * .02) head = r / k.h || .001; }
            const tall = fy < .98; // высокую картинку можно ещё и сдвинуть, чтобы голова влезла в экран
            for (let yy = tall ? -1 : 0; yy <= (tall ? 1 : 0); yy += .1) for (let y = .17; y <= .5; y += .015) {
              const c = covered(k, y, yy), cost = Math.abs(c.all - .18) + Math.max(0, c.worst - .42) * 1.2 + c.top * .5 + Math.abs(y - .27) * .3 + Math.abs(yy) * .06 + Math.max(0, .5 + yy * (1 - fy) / 2 - fy / 2 - head) * 2; if (!best || cost < best.cost) best = { y, yy, c, cost };
            }
            at.y = +best.y.toFixed(3); at.yy = +best.yy.toFixed(2); if (best.c.all > .55) { at.depth = false; note = "Персонаж закрывает часы целиком, глубину пока выключил"; }
            layout();
          }
          player.setTrack(k);
        }
        save(); springs();
      }
    } catch (e) {
      hunting = null; note = "Не получилось найти персонажа"; console.warn(e); if (stale) refresh();
      const at = cfg.library.find(x => x.id === m.id); // вторая неудача подряд: больше не мучаем компьютер
      if (at) { at.tries = (at.tries || 0) + 1; if (at.tries > 1) at.found = false; save(); }
    }
    sync();
    const now = media(); if (now && now.id !== m.id && now.depth !== false && now.found === undefined && !player?.track) hunt(now);
  }
  async function addFiles(list) {
    const files = [...list].filter(f => /^(image|video)\//.test(f.type));
    if (!files.length) { note = "Подойдут картинки, гифки и видео"; toggle(true); return; }
    toggle(true); tab = "back"; note = "Открываю…"; sync();
    for (const f of files) {
      try { const m = await Media.add(f); cfg.library.unshift(m); cfg.media = m.id; note = ""; }
      catch (e) { console.warn(e); note = e?.name === "QuotaExceededError" ? `Не хватило места для «${f.name}»` : `Не получилось открыть «${f.name}»`; }
    }
    save(); layout(); sync(); await background();
  }
  // Переносит выбор из прошлой версии.
  async function adopt() {
    const old = store("look"); if (!old || store("cfg")) return;
    if (LOOKS.some(l => l.id === old) && old !== "ocean") cfg.color = old;
    if (old === "photo") try { const b = await Media.old(); if (b) { const m = await Media.add(b); cfg.library.unshift(m); cfg.media = m.id; await Media.dropOld(); } } catch (e) { console.warn(e); }
    save(); recolor();
  }
  addEventListener("storage", e => { // другая вкладка поменяла оформление
    if (e.key === "theme") return recolor();
    if (e.key !== "cfg") return;
    if (document.hidden) stale = true; else refresh();
  });
  function refresh() {
    const was = cfg; cfg = read(); stale = false; drag = null;
    if (JSON.stringify(was.sites) !== JSON.stringify(cfg.sites)) buildDock();
    recolor(); layout(); if (was.media !== cfg.media || was.scene !== cfg.scene) background(); else { springs(); character(); }
    playing(); sync();
  }

  // ---------- панель ----------
  let tab = "back";
  const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e && k !== "list" ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; };
  const block = (title, ...kids) => el("div", { className: "block" }, el("h3", { textContent: title }), ...kids);
  const change = (fn, after) => { fn(); save(); after?.(); input(); };
  function slider(label, value, min, max, step, set, show) {
    const out = el("output"), i = el("input", { type: "range", min, max, step, value });
    const paint = () => { i.style.setProperty("--v", (i.value - min) / (max - min) * 100 + "%"); out.textContent = show(+i.value); };
    i.oninput = () => { paint(); set(+i.value); input(); }; i.onchange = save; paint();
    return el("label", { className: "slide" }, el("span", { textContent: label }), out, i);
  }
  function toggler(label, on, set, hint) {
    const i = el("input", { type: "checkbox", checked: on }); i.setAttribute("role", "switch"); i.onchange = () => set(i.checked);
    const text = el("span", { textContent: label }); if (hint) text.append(el("small", { textContent: hint }));
    return el("label", { className: "toggle" }, text, i);
  }
  function choice(name, options, value, set) {
    const box = el("div", { className: "seg", role: "group" }); box.setAttribute("aria-label", name);
    for (const [id, text] of options) { const b = el("button", { type: "button", textContent: text }); b.setAttribute("aria-pressed", id === value); b.onclick = () => set(id); box.append(b); }
    return box;
  }
  function picker(label, value, set) {
    const i = el("input", { type: "color", value }); i.oninput = () => { set(i.value); input(); }; i.onchange = save;
    return el("label", { className: "toggle" }, el("span", { textContent: label }), i);
  }
  function field(value, placeholder, max, set) {
    const i = el("input", { type: "text", value, placeholder, maxLength: max, spellcheck: false }); i.setAttribute("aria-label", placeholder);
    i.oninput = () => { set(i.value); input(); }; i.onchange = save;
    return el("div", { className: "add" }, i);
  }
  const percent = x => Math.round(x * 100) + "%";
  const thumbs = new Map();
  async function thumb(img, id) { if (!thumbs.has(id)) { const b = await Media.thumb(id).catch(() => null); if (b) thumbs.set(id, URL.createObjectURL(b)); } if (thumbs.has(id)) img.src = thumbs.get(id); }

  // ---------- оформление текстом: для ИИ и для друзей ----------
  const PARTS = ["Base", "Deep", "Bright", "Glow"];
  const describe = () => JSON.stringify({ color: cfg.color === "custom" ? cfg.custom : Object.fromEntries(PARTS.map(k => [k, toHex(palette(cfg.color)[k])])), scene: cfg.scene, clock: { ...cfg.clock, y: media()?.y ?? cfg.clock.y }, search: cfg.search, searchSize: cfg.searchSize, dock: cfg.dock, dockSize: cfg.dockSize, dockGlass: cfg.dockGlass, shape: cfg.shape, frost: cfg.frost, speed: cfg.speed });
  const RULES = `Ты оформляешь стартовый экран браузера: живые обои, стеклянные часы, поиск и док с иконками.
Ответь ТОЛЬКО одним объектом JSON, без пояснений. Можно указать лишь то, что меняешь.
color: {"Base","Deep","Bright","Glow"} в виде #rrggbb. Base и Deep очень тёмные (фон и тени), Bright насыщенный (волны), Glow светлый (блики). Текст на экране белый, фон должен оставаться тёмным.
scene: "folds" складки ткани, "glow" мягкое сияние, "peaks" горы, "planet" планета.
clock: {show, date: true или false, h12: true или false, dot: true (точка между часами и минутами) или false (двоеточие), font: "inter" | "thin" | "heavy" | "tech" | "serif" | "mono", style: "glass" | "frost" | "white" | "color" (в цвет Glow) | "own" (цвет ink), ink: "#rrggbb", size: 0.5–1.5, tall: 1–3.2 (во сколько раз цифры вытянуты вверх), x: 0–1 (0.5 середина), y: 0.13–0.55 (меньше значит выше), label: надпись вместо даты до 60 букв или ""}
search: "under" | "bottom" | "hide". searchSize: 0.5–1.6.
dock: true или false. dockSize: 0.6–1.25. dockGlass: true или false. shape: "soft" | "round" | "square".
frost: 0–1, матовость стекла. speed: 0–3, скорость обоев.`;
  const toHex = c => "#" + c.map(x => Math.round(clamp(x) * 255).toString(16).padStart(2, "0")).join("");
  // Из ответа берём только знакомые поля с допустимыми значениями: это настройки, а не программа.
  function parseLook(text) {
    const a = text.indexOf("{"), b = text.lastIndexOf("}"); if (a < 0 || b < a) return null;
    let j; try { j = JSON.parse(text.slice(a, b + 1)); } catch { return null; }
    const num = (v, lo, hi) => typeof v === "number" && isFinite(v) ? clamp(v, lo, hi) : undefined, one = (v, list) => list.includes(v) ? v : undefined;
    const bool = v => typeof v === "boolean" ? v : undefined, hex = v => /^#[0-9a-f]{6}$/i.test(v) ? v : undefined, c = j.clock && typeof j.clock === "object" ? j.clock : {};
    const real = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    const look = real({ scene: one(j.scene, SCENES.map(s => s[0])), search: one(j.search, ["under", "bottom", "hide"]), searchSize: num(j.searchSize, .5, 1.6), dock: bool(j.dock), dockSize: num(j.dockSize, .6, 1.25), dockGlass: bool(j.dockGlass), shape: one(j.shape, ["soft", "round", "square"]), frost: num(j.frost, 0, 1), speed: num(j.speed, 0, 3) });
    const clock = real({ show: bool(c.show), date: bool(c.date), h12: bool(c.h12), dot: bool(c.dot), font: one(c.font, FONTS.map(f => f[0])), style: one(c.style, ["glass", "frost", "white", "color", "own"]), ink: hex(c.ink), size: num(c.size, .5, 1.5), tall: num(c.tall, 1, TALL), x: num(c.x, 0, 1), y: num(c.y, .13, .55), label: typeof c.label === "string" ? c.label.slice(0, 60) : undefined });
    if (j.color && PARTS.every(k => hex(j.color[k]))) { look.color = "custom"; look.custom = Object.fromEntries(PARTS.map(k => [k, j.color[k]])); }
    return Object.keys(look).length + Object.keys(clock).length ? { look, clock } : null;
  }
  let before = null, aiNote = "", asking = null, wish = "";
  const say = text => { aiNote = text; sync(); };
  const redress = () => { save(); recolor(); layout(); background(); sync(); input(); };
  function wear(text) {
    const got = parseLook(text); if (!got) { say("Тут нет оформления. Нужен весь ответ, от { до }."); return false; }
    before = structuredClone(cfg);
    const m = media(); if (got.look.scene) cfg.media = null; else if (m && got.clock.y) m.y = got.clock.y;
    Object.assign(cfg, got.look); Object.assign(cfg.clock, got.clock); redress(); say("Готово. Не то? Верни как было или попроси иначе."); return true;
  }
  const request = () => `${RULES}\n\nСейчас стоит: ${describe()}\n\nЧто хочет человек: ${wish.trim() || "удиви меня красивым сочетанием"}`;
  async function gemini(key, body) {
    const root = "https://generativelanguage.googleapis.com/v1beta/", headers = { "x-goog-api-key": key, "content-type": "application/json" };
    const ask = model => fetch(`${root}${model}:generateContent`, { method: "POST", headers, body: JSON.stringify(body), signal: asking.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    let r = await ask("models/gemini-flash-latest");
    if (r.status === 404) { // имя модели сменилось: берём свежую из списка
      const all = (await (await fetch(root + "models?pageSize=200", { headers, signal: asking.signal, credentials: "omit" })).json()).models || [];
      const m = all.filter(x => x.supportedGenerationMethods?.includes("generateContent") && /^models\/gemini-[\d.]+-flash$/.test(x.name)).map(x => x.name).sort().pop();
      if (m) r = await ask(m);
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.details?.some(d => d.reason === "API_KEY_INVALID") || r.status === 403 ? "Ключ не подошёл, проверь его." : r.status === 429 ? "Бесплатный лимит кончился, попробуй позже." : r.status === 503 ? "ИИ сейчас перегружен, попробуй ещё раз." : "ИИ не ответил, попробуй ещё раз.");
    return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
  }
  async function dream() {
    if (asking) return asking.abort();
    asking = new AbortController(); const timer = setTimeout(() => asking?.abort(), 45000); say("Придумываю…");
    let text = "", bad = "";
    try { text = await gemini(store("aikey"), { contents: [{ role: "user", parts: [{ text: request() }] }], generationConfig: { responseMimeType: "application/json" } }); }
    catch (e) { bad = e.name === "AbortError" ? "Остановил." : e instanceof TypeError ? "Нет связи с ИИ." : e.message; }
    clearTimeout(timer); asking = null; bad ? say(bad) : wear(text);
  }
  const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); say(done); } catch { say("Не получилось скопировать."); } };

  const VIEW = {
    ai() {
      const key = store("aikey"), out = [], button = (text, fn, main) => { const b = el("button", { type: "button", className: main ? "wide main" : "wide", textContent: text }); b.onclick = fn; return b; };
      const area = el("textarea", { rows: 3, value: wish, maxLength: 600, placeholder: "Например: неоновый Токио ночью, тонкие высокие часы, всё спокойное" }); area.setAttribute("aria-label", "Опиши экран"); area.oninput = () => { wish = area.value; input(); };
      const ideas = el("div", { className: "ideas" });
      for (const t of ["Киберпанк", "Северное сияние", "Минимализм", "Закат в горах", "Удиви меня"]) { const b = el("button", { type: "button", textContent: t }); b.onclick = () => { wish = t; sync(); }; ideas.append(b); }
      const paste = async () => { let t = ""; try { t = await navigator.clipboard.readText(); } catch { return say("Нажми Ctrl+V, и я подхвачу ответ."); } wear(t); };
      const main = block("Опиши, каким сделать экран", area, ideas);
      if (key) main.append(button(asking ? "Остановить" : "Оформить", dream, true));
      else main.append(button("1. Скопировать запрос", () => copy(request(), "Вставь запрос в ChatGPT, Claude, Gemini или другой ИИ и скопируй его ответ."), true), button("2. Вставить ответ", paste));
      if (aiNote) { const p = el("p", { className: "note", textContent: aiNote }); p.setAttribute("role", "status"); main.append(p); }
      if (before) main.append(button("Вернуть как было", () => { cfg = { ...before, library: cfg.library, sites: cfg.sites }; before = null; aiNote = ""; redress(); }));
      out.push(main);
      const link = el("a", { href: "https://aistudio.google.com/apikey", target: "_blank", rel: "noreferrer", textContent: "aistudio.google.com/apikey" });
      if (key) out.push(block("Ключ Gemini", el("p", { className: "note", textContent: "Ключ лежит только на этом компе. В Google уходит твоё описание и настройки экрана, без картинок и сайтов." }), button("Убрать ключ", () => { try { localStorage.removeItem("aikey"); } catch {} say(""); })));
      else {
        const k = el("input", { type: "password", placeholder: "Ключ Gemini", autocomplete: "off", spellcheck: false }); k.setAttribute("aria-label", "Ключ Gemini");
        const form = el("form", { className: "add" }, k, el("button", { type: "submit", textContent: "Сохранить" })); form.onsubmit = e => { e.preventDefault(); if (k.value.trim()) { store("aikey", k.value.trim()); say(""); } };
        out.push(block("Без копирования, в один клик", el("p", { className: "note" }, "Возьми бесплатный ключ на ", link, ". Он останется на этом компе, а в Google уйдёт только описание и настройки экрана."), form));
      }
      out.push(block("Поделиться", button("Скопировать моё оформление", () => copy(describe(), "Скопировал. Друг вставит это сюда через Ctrl+V.")), ...(key ? [button("Вставить оформление", paste)] : [])));
      return out;
    },
    back() {
      const m = media(), out = [];
      // свои картинки
      const grid = el("div", { className: "grid" });
      const plus = el("button", { type: "button", className: "tile plus" }); plus.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Своё</span>'; plus.title = "Картинка, гифка или видео"; plus.onclick = () => file.click();
      grid.append(plus);
      for (const x of cfg.library) {
        const b = el("button", { type: "button", className: "tile" }), img = el("img", { alt: "", draggable: false }); thumb(img, x.id); b.append(img);
        b.setAttribute("aria-label", { image: "Картинка", anim: "Гифка", video: "Видео" }[x.kind]); b.setAttribute("aria-pressed", x.id === cfg.media);
        if (x.kind !== "image") b.append(el("em", { textContent: x.kind === "anim" ? "GIF" : "Видео" }));
        b.onclick = () => change(() => { cfg.media = x.id; note = ""; }, () => { layout(); sync(); background(); });
        const del = el("button", { type: "button", className: "del", title: "Убрать", textContent: "×" }); del.setAttribute("aria-label", "Убрать из списка");
        del.onclick = () => { const was = cfg.media === x.id; change(() => { cfg.library = cfg.library.filter(y => y.id !== x.id); if (was) cfg.media = null; }, () => { Media.remove(x.id); URL.revokeObjectURL(thumbs.get(x.id)); thumbs.delete(x.id); layout(); sync(); if (was) background(); }); };
        grid.append(el("div", { className: "cell" }, b, del));
      }
      out.push(block("Мои картинки, гифки и видео", grid, el("p", { className: "note", id: "note" })));
      if (m) {
        const depth = toggler("Персонаж поверх часов", m.depth !== false && m.found !== false, on => change(() => { m.depth = on; if (on && m.found === false) delete m.found; note = ""; }, () => { springs(); sync(); if (on && !player?.track) background(); }));
        out.push(block("Эта картинка", depth,
          slider("Цифры сквозь персонажа", m.clear ?? CLEAR, 0, 1, .01, v => { m.clear = v; }, percent),
          slider("Размытие фона", m.soft || 0, 0, 1, .01, v => { m.soft = v; springs(); }, percent),
          slider("Затемнение", m.dim ?? .1, 0, .7, .01, v => { m.dim = v; springs(); }, percent),
          slider("Масштаб", m.zoom || 1, 1, 3, .01, v => { m.zoom = v; springs(); }, percent),
          el("p", { className: "note", textContent: "Двигай картинку мышкой прямо на экране, колесо меняет масштаб." })));
      }
      // готовые
      const ready = el("div", { className: "grid" });
      for (const [id, name] of SCENES) {
        const b = el("button", { type: "button", className: "tile" }), c = el("canvas", { width: 156, height: 96 });
        if (glass) c.getContext("2d").putImageData(glass.preview(id, want, 156, 96), 0, 0);
        b.append(c, el("span", { textContent: name })); b.setAttribute("aria-pressed", !m && cfg.scene === id);
        b.onclick = () => change(() => { cfg.scene = id; cfg.media = null; note = ""; }, () => { layout(); sync(); background(); });
        ready.append(el("div", { className: "cell" }, b));
      }
      out.push(block("Готовые живые обои", ready));
      // цвет
      const dots = el("div", { className: "dots" });
      const dot = (id, name) => {
        const p = palette(id), b = el("button", { type: "button", title: name, className: id === "theme" ? "dot theme" : "dot" });
        b.setAttribute("aria-label", name); b.setAttribute("aria-pressed", cfg.color === id);
        b.style.background = id === "own" ? "conic-gradient(from 90deg, #ff5a5a, #ffd84d, #55e07a, #45c8ff, #8a6bff, #ff6bc4, #ff5a5a)" : `linear-gradient(150deg, ${css(p.Glow)}, ${css(p.Bright)} 45%, ${css(p.Deep)})`;
        if (id === "theme") b.append(el("span", { textContent: "Как рамка" }));
        b.onclick = () => change(() => { cfg.color = id; }, () => { recolor(); sync(); });
        dots.append(b);
      };
      dot("theme", "Как рамка: меняется вместе с темой Affiqs"); LOOKS.forEach(l => dot(l.id, l.name)); if (cfg.custom) dot("custom", "Из ИИ или темы друга"); dot("own", "Свой цвет");
      const color = block("Цвет экрана", dots);
      if (cfg.color === "own") {
        const set = k => v => { cfg.own[k] = v; recolor(); };
        const hue = slider("Оттенок", cfg.own.h, 0, 360, 1, set("h"), v => v + "°"); hue.classList.add("hue");
        color.append(hue, slider("Сочность", cfg.own.s, 0, 100, 1, set("s"), v => v + "%"), slider("Яркость", cfg.own.l, 0, 100, 1, set("l"), v => v + "%"));
      }
      color.append(el("p", { className: "note", textContent: cfg.color === "theme" ? "Экран меняется вместе с темой. Выбери любой цвет, и он станет отдельным." : "Цвет экрана отдельный. Цвет рамки выбирается в настройках Affiqs, раздел Appearance." }));
      out.push(color);
      return out;
    },
    clock() {
      const c = cfg.clock, m = media(), out = [], redo = () => { layout(); springs(); sync(); };
      out.push(block("Показывать", toggler("Часы", c.show, on => change(() => { c.show = on; }, redo)), toggler("Дата", c.date, on => change(() => { c.date = on; }, redo)), toggler("12-часовой формат", c.h12, on => change(() => { c.h12 = on; }, redo)), toggler("Одна точка вместо двоеточия", c.dot, on => change(() => { c.dot = on; }, redo))));
      if (!c.show) return out;
      const fonts = el("div", { className: "fonts" });
      for (const [id, name, weight, family] of FONTS) { const b = el("button", { type: "button" }, el("b", { textContent: "12" }), el("span", { textContent: name })); b.firstChild.style.font = `${weight} 27px/1 ${family}`; b.setAttribute("aria-pressed", c.font === id); b.onclick = () => change(() => { c.font = id; }, redo); fonts.append(b); }
      out.push(block("Шрифт", fonts));
      out.push(block("Цифры", choice("Цифры", [["glass", "Стекло"], ["frost", "Матовые"], ["white", "Белые"], ["color", "В цвет"], ["own", "Свои"]], c.style, id => change(() => { c.style = id; }, redo)),
        ...(c.style === "own" ? [picker("Цвет цифр", c.ink, v => { c.ink = v; fresh = true; wake(); })] : []),
        slider("Размер", c.size, .5, 1.5, .01, v => { c.size = v; layout("live"); }, percent),
        slider("Вытянуть", L.tall, 1, TALL, .01, v => { c.tall = v; layout("live"); }, percent),
        el("p", { className: "note", textContent: "Тяни часы за белые уголки прямо на экране, а за середину двигай куда хочешь. Двойной щелчок по уголку вернёт всё назад." }),
        slider("Высота на экране", 1 - (m?.y ?? c.y), .45, .87, .005, v => { if (m) m.y = 1 - v; else c.y = 1 - v; layout(); }, percent)));
      if (c.date) out.push(block("Надпись над часами", field(c.label, "Пусто: показывать дату", 60, v => { c.label = v; digits(false); })));
      return out;
    },
    screen() {
      const out = [], redo = () => { layout(); sync(); };
      out.push(block("Поиск", choice("Поиск", [["under", "Под часами"], ["bottom", "Внизу"], ["hide", "Скрыть"]], cfg.search, id => change(() => { cfg.search = id; }, redo)),
        ...(cfg.search === "hide" ? [] : [slider("Ширина", cfg.searchSize, .5, 1.6, .01, v => { cfg.searchSize = v; layout("live"); }, percent)])));
      out.push(block("Стекло и движение", slider("Матовость стекла", cfg.frost, 0, 1, .01, v => { cfg.frost = v; fresh = true; wake(); }, percent),
        slider("Скорость живых обоев", cfg.speed, 0, 3, .05, v => { cfg.speed = v; }, percent)));
      const list = el("ul", { className: "sites" }), all = sites();
      const edit = fn => change(() => { const next = all.map(s => ({ ...s })); cfg.sites = fn(next) || next; }, () => { buildDock(); layout(); sync(); });
      all.forEach((s, i) => {
        const up = el("button", { type: "button", textContent: "↑", title: "Левее в доке", disabled: !i }), rm = el("button", { type: "button", textContent: "×", title: "Убрать" });
        up.setAttribute("aria-label", `${s.name}: левее`); rm.setAttribute("aria-label", `${s.name}: убрать`);
        up.onclick = () => edit(x => { [x[i - 1], x[i]] = [x[i], x[i - 1]]; }); rm.onclick = () => edit(x => { x.splice(i, 1); });
        list.append(el("li", {}, face(s), el("span", { textContent: s.name }), up, rm));
      });
      const field = el("input", { type: "text", placeholder: "Адрес сайта, например youtube.com", spellcheck: false }); field.setAttribute("aria-label", "Адрес нового сайта");
      const form = el("form", { className: "add" }, field, el("button", { type: "submit", textContent: "Добавить" }));
      form.onsubmit = e => {
        e.preventDefault(); let u; try { u = new URL(/^https?:\/\//i.test(field.value.trim()) ? field.value.trim() : "https://" + field.value.trim()); } catch { return field.focus(); }
        if (!field.value.trim() || !u.hostname.includes(".")) return field.focus();
        const n = u.hostname.replace(/^www\./, "").split(".")[0]; edit(x => { x.push({ name: n[0].toUpperCase() + n.slice(1), url: u.href }); });
        pages.querySelector(".add input")?.focus();
      };
      out.push(block("Мои сайты", toggler("Показывать док", cfg.dock, on => change(() => { cfg.dock = on; }, redo)), toggler("Стекло под иконками", cfg.dockGlass, on => change(() => { cfg.dockGlass = on; }, redo)),
        choice("Форма иконок", [["soft", "Мягкие"], ["round", "Круглые"], ["square", "Строгие"]], cfg.shape, id => change(() => { cfg.shape = id; }, redo)), slider("Размер иконок", cfg.dockSize, .6, 1.25, .01, v => { cfg.dockSize = v; layout(); }, percent), list, form));
      const reset = el("button", { type: "button", className: "wide", textContent: "Вернуть всё как было" });
      reset.onclick = () => { if (!reset.dataset.sure) { reset.dataset.sure = 1; reset.textContent = "Точно? Картинки и сайты останутся"; return; } change(() => { cfg = { ...structuredClone(DEFAULTS), library: cfg.library, sites: cfg.sites }; }, () => { recolor(); layout(); sync(); background(); }); };
      out.push(block("Прочее", toggler("Беречь заряд и видеокарту", cfg.pause, on => change(() => { cfg.pause = on; }, playing), "Гифки и видео замирают, когда окно не активно"), reset));
      return out;
    }
  };
  function status() {
    const n = $("note"); if (!n) return; const m = media();
    n.textContent = hunting ? `Ищу персонажа${hunting.part ? " " + percent(hunting.part) : ""}…` : note || (m?.found === false && m.depth !== false ? "Персонажа на картинке не нашёл" : cfg.library.length ? "" : "Можно просто перетащить файл на экран или вставить через Ctrl+V.");
    n.hidden = !n.textContent;
  }
  let drawnTab = "";
  function sync() {
    if (panel.hidden) return;
    const y = drawnTab === tab ? pages.scrollTop : 0, focus = pages.contains(document.activeElement) ? [...pages.querySelectorAll("button,input,textarea")].indexOf(document.activeElement) : -1;
    for (const b of panel.querySelectorAll("[role=tab]")) b.setAttribute("aria-selected", b.dataset.tab === tab);
    pages.replaceChildren(...VIEW[tab]()); status(); pages.scrollTop = y; drawnTab = tab; fresh = true; wake();
    if (focus >= 0) pages.querySelectorAll("button,input,textarea")[focus]?.focus({ preventScroll: true });
  }
  for (const b of panel.querySelectorAll("[role=tab]")) b.onclick = () => { tab = b.dataset.tab; sync(); };
  function toggle(open) {
    if (!!S.panel.to === open) return input();
    S.panel.to = open ? 1 : 0; look.setAttribute("aria-expanded", open); document.body.classList.toggle("editing", open);
    if (open) { panel.hidden = false; sync(); setTimeout(() => { panel.classList.add("on"); }, 110); }
    else { panel.classList.remove("on"); note = ""; setTimeout(() => { if (!S.panel.to) { panel.hidden = true; pages.replaceChildren(); } }, 180); }
    input();
  }
  file.onchange = () => { const list = [...file.files]; file.value = ""; if (list.length) addFiles(list); };
  look.onclick = e => { e.stopPropagation(); toggle(!S.panel.to); };
  look.addEventListener("pointerdown", () => { S.look.to = .86; wake(); });
  // Часы тянутся за уголки, как на айфоне, только в высоту: вниз выше, вверх обратно и мельче. За середину их двигают.
  let pull = null;
  const setY = y => { const m = media(), v = clamp(y, .13, .55); if (m) m.y = v; else cfg.clock.y = v; };
  const settle = () => { save(); layout(); sync(); input(); };
  box.addEventListener("pointerdown", e => {
    if (e.button || !S.panel.to) return; e.stopPropagation(); box.setPointerCapture(e.pointerId);
    pull = { x: e.clientX, y: e.clientY, side: +e.target.dataset.side || 0, size: cfg.clock.size, font: L.font, cap: L.cap, at: media()?.y ?? cfg.clock.y, ax: L.x, moved: false };
    box.classList.add("held");
  });
  box.addEventListener("pointermove", e => {
    if (!pull) return;
    const dx = e.clientX - pull.x, dy = e.clientY - pull.y, c = cfg.clock;
    if (!pull.moved && Math.hypot(dx, dy) < 4) return; pull.moved = true;
    if (!pull.side) { setY(pull.at + dy / H); const x = pull.ax + dx; c.x = Math.abs(x - W / 2) < 18 ? .5 : clamp(x / W); return layout("live"); }
    const most = Math.max(1, pull.size), one = pull.font / pull.size * CAP, high = pull.cap + dy; // most: ширина, при которой цифры начинают вытягиваться
    c.size = clamp(high / one, .5, most); const tall = high / (one * most); c.tall = clamp(tall < 1.18 ? 1 : tall, 1, TALL);
    layout("live"); c.tall = L.tall;
  });
  const drop = () => { if (!pull) return; const was = pull; pull = null; box.classList.remove("held"); if (!was.moved && !was.side) tab = "clock"; settle(); };
  box.addEventListener("pointerup", drop); box.addEventListener("pointercancel", drop);
  for (const g of box.children) {
    g.ondblclick = () => { cfg.clock.size = cfg.clock.tall = 1; cfg.clock.x = .5; settle(); };
    g.onkeydown = e => {
      const c = cfg.clock, d = { ArrowDown: [0, .2], ArrowUp: [0, -.2], ArrowRight: [.05, 0], ArrowLeft: [-.05, 0] }[e.key]; if (!d) return;
      e.preventDefault(); c.size = clamp(c.size + d[0], .5, 1.5); c.tall = clamp(L.tall + d[1], 1, TALL); settle();
    };
  }
  // Подержать палец на часах: откроется их настройка.
  let hold = 0;
  addEventListener("pointerdown", e => {
    clearTimeout(hold); const r = box.getBoundingClientRect();
    if (S.panel.to || e.button || !cfg.clock.show || !free(e.target) || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    hold = setTimeout(() => { tab = "clock"; toggle(true); }, 420);
  });
  for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => clearTimeout(hold));
  // Пока панель открыта, картинку можно таскать и масштабировать прямо на экране.
  let drag = null;
  const free = t => !t.closest?.("#panel, #look, #search, #dock");
  addEventListener("pointerdown", e => { if (S.panel.to && e.button === 0 && free(e.target)) drag = { x: e.clientX, y: e.clientY, moved: false, m: media() }; });
  addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true; if (!drag.m || !glass?.photo) return;
    const [fx, fy] = glass.fit(drag.m.zoom || 1); drag.x = e.clientX; drag.y = e.clientY;
    if (fx < .999) drag.m.x = clamp((drag.m.x || 0) - dx / W * fx * 2 / (1 - fx), -1, 1);
    if (fy < .999) drag.m.yy = clamp((drag.m.yy || 0) - dy / H * fy * 2 / (1 - fy), -1, 1);
    springs(); S.px.x = S.px.to; S.py.x = S.py.to;
  });
  addEventListener("pointerup", () => { if (drag) { drag.moved ? save() : toggle(false); drag = null; } });
  addEventListener("pointercancel", () => { drag = null; icons.forEach(i => i.press.to = 1); S.look.to = 1; wake(); });
  let wheelEnd = 0;
  addEventListener("wheel", e => {
    const m = media(); if (!S.panel.to || !m || !free(e.target)) return;
    m.zoom = clamp((m.zoom || 1) * Math.exp(-e.deltaY * .0012), 1, 3); springs(); clearTimeout(wheelEnd); wheelEnd = setTimeout(() => { save(); sync(); }, 250); input();
  }, { passive: true });
  // Перетащить файл или вставить из буфера.
  const hasFile = e => [...e.dataTransfer?.types || []].includes("Files");
  addEventListener("dragover", e => { if (hasFile(e)) { e.preventDefault(); document.body.classList.add("dropping"); } });
  addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("dropping"); });
  addEventListener("drop", e => { document.body.classList.remove("dropping"); if (hasFile(e)) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
  addEventListener("paste", e => { const words = e.clipboardData?.getData("text/plain") || ""; if (S.panel.to && tab === "ai" && e.target.type !== "password" && parseLook(words)) { e.preventDefault(); return void wear(words); } if (e.target.closest?.("input") && e.clipboardData?.types.includes("text/plain")) return; if (e.clipboardData?.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } });
  addEventListener("keydown", e => {
    input();
    if (e.key === "Escape" && S.panel.to) { toggle(false); look.focus(); }
    else if (e.target === document.body && !S.panel.to && cfg.search !== "hide" && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) q.focus();
  });

  // ---------- открытие сайта ----------
  // Сайт вырастает из своей иконки, как приложение на айфоне. Загрузка идёт сразу, анимация её не ждёт.
  const SPRING = "linear(0, .012 2.5%, .05 5.3%, .19 11.5%, .52 23%, .68 29.5%, .80 36%, .885 43%, .945 51%, .98 60%, .996 71%, 1.001 82%, 1)";
  let opened = null;
  const inset = (r, R) => `inset(${r.top}px ${W - r.right}px ${H - r.bottom}px ${r.left}px round ${R}px)`;
  function shade(face) { // тёмный оттенок цвета самой иконки
    const img = face?.matches?.("img") ? face : face?.querySelector?.("img");
    let rgb = colors?.Bright ?? [.1, .13, .17];
    try {
      const c = new OffscreenCanvas(12, 12), x = c.getContext("2d"); x.drawImage(img, 0, 0, 12, 12);
      const d = x.getImageData(0, 0, 12, 12).data; let best = .12; // почти серые иконки цвета не дают
      for (let i = 0; i < d.length; i += 4) { const p = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255], [, s, l] = toHsl(p), w = s * (1 - Math.abs(2 * l - 1)) * d[i + 3]; if (w > best) { best = w; rgb = p; } }
    } catch {}
    const [h, s] = toHsl(rgb); return [hsl(h, Math.min(s, .62), .27), hsl(h, Math.min(s, .55), .09)].map(css);
  }
  function launch(url, from, radius, face) {
    if (opened) return;
    if (reduced) { location.href = url; return; }
    const box = document.createElement("div"), [a, b] = shade(face); box.id = "opening"; box.style.background = `linear-gradient(170deg, ${a}, ${b})`;
    const big = { duration: 480, easing: SPRING, fill: "both" };
    if (face) {
      const pic = face.cloneNode(true); pic.classList.add("pic"); box.append(pic);
      const size = 104, k = from.width / size, x = from.left + from.width / 2 - W / 2, y = from.top + from.height / 2 - H / 2;
      pic.animate([{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${k})` }, { transform: "translate(-50%, -50%)" }], big);
    }
    document.body.append(box);
    const R = Math.min(W, H) * .16; // углы круглые всю дорогу: край уходит за экран раньше, чем распрямится
    const grow = box.animate([{ clipPath: inset(from, radius) }, { clipPath: inset({ top: -R, right: W + R, bottom: H + R, left: -R }, R) }], big);
    const back = [$("gl"), document.querySelector("main")].map(e => e.animate([{ transform: "none", filter: "none" }, { transform: "scale(1.07)", filter: "brightness(.55)" }], { ...big, duration: 420 }));
    opened = { box, grow, back };
    setTimeout(() => { location.href = url; }, 90);
    // Скачивание или чужая программа вкладку не меняют: тогда экран возвращается сам.
    opened.timer = setTimeout(() => close(), 9000);
  }
  function close() { // сайт сворачивается обратно в иконку
    const o = opened; if (!o) return; opened = null; clearTimeout(o.timer);
    for (const a of [o.grow, ...o.back]) { a.updatePlaybackRate(-1.15); a.play(); }
    o.grow.onfinish = () => { o.box.remove(); o.back.forEach(a => a.cancel()); };
    last = 0; fresh = true; wake();
  }
  addEventListener("pageshow", e => { if (e.persisted) close(); });
  dock.addEventListener("click", e => {
    const a = e.target.closest("a"); if (!a || e.button || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
    e.preventDefault(); const face = a.firstElementChild, r = face.getBoundingClientRect(); launch(a.href, r, r.width * .24, face);
  });
  dock.addEventListener("pointerdown", e => { // соединение начинаем, пока палец ещё на кнопке
    const a = e.target.closest("a"); if (!a || e.button) return;
    const l = document.createElement("link"); l.rel = "preconnect"; l.href = new URL(a.href).origin; document.head.append(l);
  });

  // ---------- поиск ----------
  search.addEventListener("pointerdown", e => { if (e.target !== q) { e.preventDefault(); q.focus(); } S.search.to = .975; wake(); });
  addEventListener("pointerup", () => { S.search.to = document.activeElement === q ? 1.035 : 1; });
  q.addEventListener("focus", () => { S.search.to = 1.035; wake(); });
  q.addEventListener("blur", () => { S.search.to = 1; wake(); });
  function address(t) { // адрес сайта или null, если это поиск
    const local = /^(localhost|\d{1,3}(\.\d{1,3}){3}|[\w-]+\.local)(:\d+)?([/?#]\S*)?$/i;
    const site = /^([\p{L}\d-]+(\.[\p{L}\d-]+)*\.\p{L}{2,})(:\d+)?([/?#]\S*)?$/iu;
    const filename = /^[^/?#:]+\.(js|ts|jsx|tsx|py|txt|json|css|html|exe|dll|cpp|lua|luau|rbxl|png|jpg|gif|mp3|mp4|wav|flp|pdf|docx?|zip|rar)$/i;
    const url = /^https?:\/\/\S+$/i.test(t) ? t : local.test(t) ? "http://" + t : site.test(t) && !filename.test(t) ? "https://" + t : null;
    try { return url && new URL(url).href; } catch { return null; }
  }
  search.addEventListener("submit", e => {
    e.preventDefault();
    const t = q.value.trim();
    if (!t) return;
    const r = search.getBoundingClientRect(), fly = u => launch(u, r, r.height / 2);
    const to = address(t);
    if (to) fly(to);
    else if (globalThis.chrome?.search?.query) chrome.search.query({ text: t, disposition: "CURRENT_TAB" });
    else location.href = "https://www.google.com/search?q=" + encodeURIComponent(t);
  });

  // ---------- мышь ----------
  const track = e => {
    pointer = { x: e.clientX, y: e.clientY };
    let hit = -1;
    if (pointer.y > L.dockY - L.dockH / 2 - L.icon * .35 && pointer.y < L.dockY + L.dockH / 2)
      icons.forEach((i, n) => { if (Math.abs(pointer.x - i.cx) < (L.icon * i.size.x + L.gap) / 2) hit = n; });
    over = cfg.dock ? hit : -1; input();
  };
  addEventListener("pointermove", track, { passive: true });
  addEventListener("pointerdown", track, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer = { x: -1e4, y: -1e4 }; over = -1; wake(); });
  addEventListener("focus", () => { away = false; playing(); input(); });
  addEventListener("blur", () => { away = true; setTimeout(playing, 1500); wake(); });
  // Давно спрятанная вкладка отдаёт видеопамять и забирает её обратно, когда её открывают.
  let asleep = null, bedtime = 0;
  function doze() {
    clearTimeout(bedtime);
    if (document.hidden) bedtime = setTimeout(() => { if (document.hidden && glass && !hunting && !loading) { asleep = glass.gl.getExtension("WEBGL_lose_context"); asleep?.loseContext(); } }, 120000);
    else if (asleep) { asleep.restoreContext(); asleep = null; }
  }
  document.addEventListener("visibilitychange", () => {
    doze(); if (!document.hidden) away = false;
    playing(); if (document.hidden) return;
    last = 0; fresh = true;
    if (stale) refresh(); else if (failed) background(); else character();
    digits(false); input();
  });
  addEventListener("resize", () => layout(true));
  (function sharp() { matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => { layout(); sharp(); }, { once: true }); })();

  // ---------- старт ----------
  (async () => {
    buildDock(); recolor(); layout();
    await Promise.race([Promise.all(["700", "300", "900"].map(w => document.fonts.load(w + " 100px Inter", "0123456789:"))), new Promise(r => setTimeout(r, 600))]);
    const canvas = $("gl"), start = () => { made = ""; glass = new Glass(canvas); document.documentElement.classList.remove("nogl"); };
    try { start(); } catch (e) { console.warn("Стекло не запустилось:", e); document.documentElement.classList.add("nogl"); }
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); turn++; loading?.close(); player?.close(); loading = player = glass = null; document.documentElement.classList.add("nogl"); });
    canvas.addEventListener("webglcontextrestored", () => { try { start(); layout(); glass.setScene(cfg.scene); background(true); } catch (e) { console.warn(e); } });
    await adopt();
    ready = true; layout();
    if (glass) { glass.setScene(cfg.scene); await Promise.race([background(true), new Promise(r => setTimeout(r, 1200))]); }
    layout();
    if (!reduced) { S.search.x = .9; icons.forEach((ic, i) => { ic.press.x = .55; ic.press.v = -i * .35; }); wake(); }
    document.documentElement.classList.add("ready");
    tick(); doze();
  })();
})();
