/*
 * Home-page hero: a slideshow of interactive microstructure backgrounds.
 *
 *   Atoms    2D polycrystal of close-packed atoms; the cursor indents it.
 *   Grains   EBSD-style map; the cursor "scans" and reveals orientation colours.
 *   Texture  a field of unit cells, one per grain, slowly spinning; near the
 *            cursor they rotate toward the nearest cube-aligned orientation,
 *            so their IPF colour shifts toward 001 (red).
 *   Graph    grain-adjacency network on springs; the cursor pushes nodes.
 *
 * Scenes crossfade every few seconds, pause while someone is interacting,
 * and stop drawing when the hero is off-screen or the tab is hidden.
 */
(() => {
  const hero = document.querySelector(".hero");
  if (!hero || !window.Micro) return;
  const { randomEuler, eulerToG, ipfColor, polycrystal, CUBIC } = window.Micro;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const DWELL = 9000, FADE = 900, IDLE_AFTER_INPUT = 6000;

  /* ---------- theme ---------- */
  let C = {};
  const hex = (h) => {
    h = h.trim().replace("#", "");
    if (h.length === 3) h = [...h].map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    C = {
      dark: document.documentElement.dataset.theme === "dark",
      bg: hex(v("--hero-bg") || "#e6eaf0"),
      bond: v("--lattice-bond"), hot: v("--lattice-hot"),
      grains: v("--lattice-grains").split(",").map((s) => s.trim()),
      ink: hex(v("--ink") || "#17223b"),
    };
  }
  const mix = (rgb, k) => rgb.map((c, i) => Math.round(c * (1 - k) + C.bg[i] * k));
  const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  /* ---------- shared pointer ---------- */
  const pointer = { x: -1e4, y: -1e4, active: false, last: 0 };

  function sizeCanvas(cv) {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W: r.width, H: r.height, dpr };
  }

  /* ================= Atoms ================= */
  function Atoms(cv) {
    const A = 15, R = 95, PUSH = 18, K = 0.09, DAMP = 0.78;
    let ctx, W, H, atoms = [], bonds = [];
    function build() {
      ({ ctx, W, H } = sizeCanvas(cv));
      const nG = Math.max(4, Math.round((W * H) / 70000));
      const seeds = Array.from({ length: nG }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, th: Math.random() * Math.PI / 3, c: i % 5 }));
      const owner = (x, y) => { let b = 0, bd = Infinity; seeds.forEach((s, i) => { const d = (x - s.x) ** 2 + (y - s.y) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
      const cell = A * 1.2, grid = new Map();
      const near = (x, y, fn) => { const cx = Math.floor(x / cell), cy = Math.floor(y / cell); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) (grid.get(`${cx + i},${cy + j}`) || []).forEach(fn); };
      atoms = [];
      const span = Math.hypot(W, H) / 2 + 2 * A;
      seeds.forEach((s, gi) => {
        const c = Math.cos(s.th), sn = Math.sin(s.th), rows = Math.ceil(span / (A * 0.866)), cols = Math.ceil(span / A);
        for (let j = -rows; j <= rows; j++) for (let i = -cols; i <= cols; i++) {
          const lx = (i + (j & 1) * 0.5) * A + s.x * 0.37, ly = j * A * 0.866 + s.y * 0.53;
          const x = W / 2 + lx * c - ly * sn, y = H / 2 + lx * sn + ly * c;
          if (x < -A || y < -A || x > W + A || y > H + A || owner(x, y) !== gi) continue;
          let clash = false;
          near(x, y, (o) => { if ((o.x0 - x) ** 2 + (o.y0 - y) ** 2 < (A * 0.72) ** 2) clash = true; });
          if (clash) continue;
          // Start displaced: the lattice "quenches" into place when the scene appears.
          const a = { x0: x, y0: y, x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30, vx: 0, vy: 0, g: gi, c: s.c };
          atoms.push(a);
          const k = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
          (grid.get(k) || grid.set(k, []).get(k)).push(a);
        }
      });
      atoms.forEach((a, i) => (a.i = i));
      bonds = [];
      for (const a of atoms) near(a.x0, a.y0, (b) => { if (b.i > a.i && b.g === a.g && (b.x0 - a.x0) ** 2 + (b.y0 - a.y0) ** 2 < (A * 1.08) ** 2) bonds.push(a, b); });
    }
    function enter() { for (const a of atoms) { a.x = a.x0 + (Math.random() - 0.5) * 30; a.y = a.y0 + (Math.random() - 0.5) * 30; a.vx = a.vy = 0; } }
    function frame() {
      let moving = false;
      for (const a of atoms) {
        let tx = a.x0, ty = a.y0;
        if (pointer.active) {
          const dx = a.x0 - pointer.x, dy = a.y0 - pointer.y, d2 = dx * dx + dy * dy;
          if (d2 < R * R * 2.2) { const d = Math.sqrt(d2) || 1, f = PUSH * Math.exp(-d2 / (R * R * 0.45)); tx += (dx / d) * f; ty += (dy / d) * f; }
        }
        a.vx = (a.vx + (tx - a.x) * K) * DAMP; a.vy = (a.vy + (ty - a.y) * K) * DAMP;
        a.x += a.vx; a.y += a.vy;
        if (Math.abs(a.vx) + Math.abs(a.vy) > 0.02) moving = true;
      }
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1; ctx.strokeStyle = C.bond; ctx.beginPath();
      const hot = [];
      for (let i = 0; i < bonds.length; i += 2) {
        const a = bonds[i], b = bonds[i + 1], len = Math.hypot(a.x - b.x, a.y - b.y);
        if (len > A * 1.9) continue;
        if (Math.abs(len - A) > A * 0.14) { hot.push(a, b); continue; }
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      if (hot.length) { ctx.strokeStyle = C.hot; ctx.lineWidth = 1.4; ctx.beginPath(); for (let i = 0; i < hot.length; i += 2) { ctx.moveTo(hot[i].x, hot[i].y); ctx.lineTo(hot[i + 1].x, hot[i + 1].y); } ctx.stroke(); }
      C.grains.forEach((col, c) => { ctx.fillStyle = col; ctx.beginPath(); for (const a of atoms) if (a.c === c) { ctx.moveTo(a.x + 2.6, a.y); ctx.arc(a.x, a.y, 2.6, 0, TAU); } ctx.fill(); });
      return moving || pointer.active;
    }
    return { build, enter, frame };
  }

  /* ================= Grains (EBSD reveal) ================= */
  function Grains(cv) {
    const STEP = 3;
    let ctx, W, H, m, mono, color, mask, tmp, t0 = 0;
    function build() {
      ({ ctx, W, H } = sizeCanvas(cv));
      m = polycrystal(W, H, Math.max(16, Math.round((W * H) / 5200)), STEP);
      const { gw, gh, label, grains } = m;
      const mk = () => { const c = document.createElement("canvas"); c.width = gw; c.height = gh; return c; };
      mono = mk(); color = mk(); mask = mk(); tmp = mk();
      paintBase();
    }
    function paintBase() {
      const { gw, gh, label, grains } = m;
      const a = new ImageData(gw, gh), b = new ImageData(gw, gh);
      const gb = mix(C.ink, C.dark ? 0.55 : 0.55);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const p = y * gw + x, l = label[p];
        const edge = (x + 1 < gw && label[p + 1] !== l) || (y + 1 < gh && label[p + gw] !== l);
        const g = grains[l].rgb;
        const lum = 0.3 * g[0] + 0.55 * g[1] + 0.15 * g[2];
        const grey = mix([lum, lum, lum], C.dark ? 0.86 : 0.8);
        const tinted = mix(g, C.dark ? 0.86 : 0.84);
        const cA = edge ? gb : tinted.map((v, i) => (v + grey[i]) / 2);
        const cB = edge ? gb : mix(g, C.dark ? 0.12 : 0.1);
        a.data.set([cA[0], cA[1], cA[2], 255], p * 4);
        b.data.set([cB[0], cB[1], cB[2], 255], p * 4);
      }
      mono.getContext("2d").putImageData(a, 0, 0);
      color.getContext("2d").putImageData(b, 0, 0);
    }
    function enter() {
      // Flash the full orientation map, then let it fade to the scan view.
      const mc = mask.getContext("2d");
      mc.globalCompositeOperation = "source-over"; mc.fillStyle = "#000"; mc.fillRect(0, 0, mask.width, mask.height);
      t0 = performance.now();
    }
    function frame(now) {
      const mc = mask.getContext("2d"), sx = m.gw / W, sy = m.gh / H;
      // Decay old reveal.
      mc.globalCompositeOperation = "destination-out";
      mc.fillStyle = "rgba(0,0,0,0.035)"; mc.fillRect(0, 0, mask.width, mask.height);
      // Probe: the pointer, or an automatic raster-like path when idle.
      let px = pointer.x, py = pointer.y;
      const auto = !pointer.active;
      if (auto) {
        const t = (now - t0) / 1000;
        px = W * (0.55 + 0.38 * Math.sin(t * 0.37)); py = H * (0.5 + 0.38 * Math.sin(t * 0.61 + 1));
      }
      const r = (auto ? 90 : 120) * sx;
      const g = mc.createRadialGradient(px * sx, py * sy, 0, px * sx, py * sy, r);
      g.addColorStop(0, "rgba(0,0,0,0.5)"); g.addColorStop(1, "rgba(0,0,0,0)");
      mc.globalCompositeOperation = "source-over"; mc.fillStyle = g;
      mc.beginPath(); mc.arc(px * sx, py * sy, r, 0, TAU); mc.fill();
      // Compose: mono everywhere, colour where the mask is.
      const tc = tmp.getContext("2d");
      tc.globalCompositeOperation = "source-over"; tc.clearRect(0, 0, tmp.width, tmp.height);
      tc.drawImage(color, 0, 0); tc.globalCompositeOperation = "destination-in"; tc.drawImage(mask, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mono, 0, 0, W, H); ctx.drawImage(tmp, 0, 0, W, H);
      // Probe ring, like a beam position marker.
      ctx.strokeStyle = C.hot; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(px, py, 7, 0, TAU); ctx.moveTo(px - 13, py); ctx.lineTo(px - 9, py); ctx.moveTo(px + 9, py); ctx.lineTo(px + 13, py);
      ctx.moveTo(px, py - 13); ctx.lineTo(px, py - 9); ctx.moveTo(px, py + 9); ctx.lineTo(px, py + 13); ctx.stroke();
      ctx.globalAlpha = 1;
      return true;
    }
    return { build, enter, frame, retheme: () => m && paintBase() };
  }

  /* ================= Texture (aligning cubes) ================= */
  const qmul = (a, b) => [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
  const qnorm = (q) => { const n = Math.hypot(...q); return q.map((x) => x / n); };
  const qrand = () => { // Shoemake: uniform on SO(3)
    const u = Math.random(), v = Math.random(), w = Math.random();
    return [Math.sqrt(1 - u) * Math.sin(TAU * v), Math.sqrt(1 - u) * Math.cos(TAU * v), Math.sqrt(u) * Math.sin(TAU * w), Math.sqrt(u) * Math.cos(TAU * w)];
  };
  const qmat = ([w, x, y, z]) => [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
  const matq = (m) => {
    const t = m[0][0] + m[1][1] + m[2][2];
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [s / 4, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s]; }
    if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; return [(m[2][1] - m[1][2]) / s, s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s]; }
    if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; return [(m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s]; }
    const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; return [(m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4];
  };
  const SYM = CUBIC.map(matq);
  const slerp = (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map((x) => -x); d = -d; }
    if (d > 0.9995) return qnorm(a.map((x, i) => x + t * (b[i] - x)));
    const th = Math.acos(d), s = Math.sin(th);
    return a.map((x, i) => (Math.sin((1 - t) * th) * x + Math.sin(t * th) * b[i]) / s);
  };

  function Texture(cv) {
    let ctx, W, H, cubes = [];
    const VIEW = qmat(qnorm(qmul([Math.cos(-0.42), Math.sin(-0.42), 0, 0], [Math.cos(0.3), 0, 0, Math.sin(0.3)])));
    const LIGHT = (() => { const v = [-0.45, 0.55, 0.7]; const n = Math.hypot(...v); return v.map((x) => x / n); })();
    const FACES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
    function build() {
      ({ ctx, W, H } = sizeCanvas(cv));
      const gap = 64;
      cubes = [];
      for (let y = gap * 0.6; y < H + gap; y += gap * 0.87) {
        const row = Math.round(y / (gap * 0.87));
        for (let x = (row & 1 ? gap / 2 : 0) - gap / 2; x < W + gap; x += gap) {
          const ax = qnorm([0, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5].map((v, i) => (i ? v : 0)));
          cubes.push({ x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14, q: qrand(), w: 0, axis: ax.slice(1), speed: 0.002 + Math.random() * 0.004, s: 17 + Math.random() * 7 });
        }
      }
    }
    function enter() { for (const c of cubes) c.w = 0; }
    function frame() {
      ctx.clearRect(0, 0, W, H);
      const R2 = 150 * 150;
      for (const c of cubes) {
        // Slow free rotation about each cube's own axis.
        if (!reduceMotion) {
          const h = c.speed / 2, sh = Math.sin(h);
          c.q = qnorm(qmul([Math.cos(h), c.axis[0] * sh, c.axis[1] * sh, c.axis[2] * sh], c.q));
        }
        const d2 = pointer.active ? (c.x - pointer.x) ** 2 + (c.y - pointer.y) ** 2 : Infinity;
        const target = pointer.active ? Math.exp(-d2 / R2) : 0;
        c.w += (target - c.w) * 0.08;
        // Nearest cube-aligned orientation among the 24 symmetric equivalents.
        let best = SYM[0], bd = -1;
        for (const s of SYM) { const d = Math.abs(s[0] * c.q[0] + s[1] * c.q[1] + s[2] * c.q[2] + s[3] * c.q[3]); if (d > bd) { bd = d; best = s; } }
        const q = c.w > 0.002 ? slerp(c.q, best, Math.min(1, c.w * 1.1)) : c.q;
        const Rm = qmat(q);
        const rgb = ipfColor([[Rm[0][0], Rm[1][0], Rm[2][0]], [Rm[0][1], Rm[1][1], Rm[2][1]], [Rm[0][2], Rm[1][2], Rm[2][2]]]);
        const base = mix(rgb, C.dark ? 0.35 + 0.25 * (1 - c.w) : 0.42 + 0.3 * (1 - c.w));
        // Project: sample frame -> view -> screen (y up in view, so flip).
        const VR = VIEW.map((r) => [0, 1, 2].map((j) => r[0] * Rm[0][j] + r[1] * Rm[1][j] + r[2] * Rm[2][j]));
        const h = c.s / 2;
        for (const [ax, sg] of FACES) {
          const n = [VR[0][ax] * sg, VR[1][ax] * sg, VR[2][ax] * sg];
          if (n[2] <= 0) continue;
          const u = (ax + 1) % 3, v = (ax + 2) % 3;
          const lit = 0.6 + 0.4 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
          ctx.fillStyle = rgba(base.map((x) => Math.round(x * lit)));
          ctx.beginPath();
          [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([a, b], k) => {
            const px = (VR[0][ax] * sg + VR[0][u] * a + VR[0][v] * b) * h, py = (VR[1][ax] * sg + VR[1][u] * a + VR[1][v] * b) * h;
            (k ? ctx.lineTo : ctx.moveTo).call(ctx, c.x + px, c.y - py);
          });
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = rgba(mix(C.ink, C.dark ? 0.6 : 0.55), 0.6); ctx.lineWidth = 0.8; ctx.stroke();
        }
      }
      return !reduceMotion || pointer.active;
    }
    return { build, enter, frame };
  }

  /* ================= Graph ================= */
  function Graph(cv) {
    const K = 0.07, DAMP = 0.8, R = 130, PUSH = 34;
    let ctx, W, H, nodes = [], edges = [];
    function build() {
      ({ ctx, W, H } = sizeCanvas(cv));
      const m = polycrystal(W, H, Math.max(16, Math.round((W * H) / 7500)), 4);
      nodes = m.grains.filter((g) => g.area).map((g) => ({ id: g.id, x0: g.x, y0: g.y, x: g.x, y: g.y, vx: 0, vy: 0, r: 2.5 + Math.sqrt(g.area) * 26, rgb: g.rgb }));
      const byId = new Map(nodes.map((n) => [n.id, n]));
      edges = m.edges.map(([a, b]) => [byId.get(a), byId.get(b)]).filter(([a, b]) => a && b).map(([a, b]) => [a, b, Math.hypot(a.x0 - b.x0, a.y0 - b.y0)]);
    }
    function enter() { for (const n of nodes) { n.x = W / 2 + (n.x0 - W / 2) * 0.55; n.y = H / 2 + (n.y0 - H / 2) * 0.55; n.vx = n.vy = 0; } }
    function frame() {
      let moving = false;
      for (const n of nodes) {
        let tx = n.x0, ty = n.y0;
        if (pointer.active) {
          const dx = n.x0 - pointer.x, dy = n.y0 - pointer.y, d2 = dx * dx + dy * dy;
          if (d2 < R * R * 2.5) { const d = Math.sqrt(d2) || 1, f = PUSH * Math.exp(-d2 / (R * R * 0.5)); tx += (dx / d) * f; ty += (dy / d) * f; }
        }
        n.vx = (n.vx + (tx - n.x) * K) * DAMP; n.vy = (n.vy + (ty - n.y) * K) * DAMP;
        n.x += n.vx; n.y += n.vy;
        if (Math.abs(n.vx) + Math.abs(n.vy) > 0.02) moving = true;
      }
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round";
      for (const [a, b, L] of edges) {
        const strain = Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - L) / L;
        const hot = strain > 0.08;
        ctx.strokeStyle = hot ? C.hot : rgba(mix(C.ink, C.dark ? 0.55 : 0.62), 0.7);
        ctx.lineWidth = hot ? 1.6 : 1.1;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (const n of nodes) {
        ctx.fillStyle = rgba(mix(n.rgb, C.dark ? 0.35 : 0.45));
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(mix(C.ink, C.dark ? 0.5 : 0.5), 0.55); ctx.lineWidth = 1; ctx.stroke();
      }
      return moving || pointer.active;
    }
    return { build, enter, frame };
  }

  /* ================= slideshow controller ================= */
  const stage = hero.querySelector(".hero-stage");
  const tabs = [...hero.querySelectorAll(".scene-tab")];
  const note = hero.querySelector(".hero-note");
  const pauseBtn = hero.querySelector(".scene-pause");
  const makers = { atoms: Atoms, grains: Grains, texture: Texture, graph: Graph };
  const scenes = tabs.map((t) => {
    const cv = stage.querySelector(`canvas[data-scene="${t.dataset.scene}"]`);
    return { key: t.dataset.scene, tab: t, cv, impl: makers[t.dataset.scene](cv), built: false, note: t.dataset.note };
  });
  let cur = 0, prev = -1, fadeUntil = 0, autoplay = !reduceMotion, nextAt = 0, visible = true, running = false;

  function show(i, manual) {
    if (i === cur && scenes[i].built) return;
    prev = i === cur ? -1 : cur; cur = i;
    const s = scenes[i];
    if (!s.built) { s.impl.build(); s.built = true; }
    if (!reduceMotion) s.impl.enter?.();
    scenes.forEach((sc, k) => { sc.cv.classList.toggle("on", k === i); sc.tab.setAttribute("aria-selected", k === i); sc.tab.tabIndex = k === i ? 0 : -1; });
    note.textContent = s.note;
    fadeUntil = performance.now() + FADE;
    nextAt = performance.now() + (manual ? DWELL * 1.6 : DWELL);
    hero.style.setProperty("--dwell", `${manual ? DWELL * 1.6 : DWELL}ms`);
    hero.classList.remove("ticking"); void hero.offsetWidth; if (autoplay) hero.classList.add("ticking");
    kick();
  }

  function loop(now) {
    if (!visible) { running = false; return; }
    const keep = scenes[cur].impl.frame(now);
    if (prev >= 0 && now < fadeUntil && scenes[prev].built) scenes[prev].impl.frame(now);
    if (autoplay && now > nextAt) {
      if (now - pointer.last < IDLE_AFTER_INPUT) nextAt = now + 1500;
      else show((cur + 1) % scenes.length, false);
    }
    if (keep || now < fadeUntil || autoplay) requestAnimationFrame(loop);
    else running = false;
  }
  function kick() { if (!running && visible) { running = true; requestAnimationFrame(loop); } }

  // Pointer over the whole hero (text and controls on top don't block it).
  const setPointer = (e) => {
    const r = stage.getBoundingClientRect();
    pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.last = performance.now();
  };
  hero.addEventListener("pointermove", (e) => { setPointer(e); pointer.active = e.pointerType === "mouse" || e.buttons > 0 || e.pressure > 0; kick(); });
  hero.addEventListener("pointerdown", (e) => { setPointer(e); pointer.active = true; kick(); });
  const release = () => { pointer.active = false; kick(); };
  hero.addEventListener("pointerleave", release);
  hero.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") release(); });
  hero.addEventListener("pointercancel", release);

  tabs.forEach((t, i) => {
    t.addEventListener("click", () => show(i, true));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault(); const j = (i + d + tabs.length) % tabs.length; show(j, true); tabs[j].focus();
    });
  });
  const setAutoplay = (on) => {
    autoplay = on;
    pauseBtn.setAttribute("aria-pressed", String(!on));
    pauseBtn.setAttribute("aria-label", on ? "Pause slideshow" : "Play slideshow");
    hero.classList.toggle("paused", !on);
    if (on) { nextAt = performance.now() + DWELL; hero.style.setProperty("--dwell", `${DWELL}ms`); hero.classList.remove("ticking"); void hero.offsetWidth; hero.classList.add("ticking"); }
    kick();
  };
  pauseBtn.addEventListener("click", () => setAutoplay(!autoplay));
  if (reduceMotion) setAutoplay(false);

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }).observe(hero);
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) kick(); });
  document.addEventListener("themechange", () => { readTheme(); scenes.forEach((s) => s.built && s.impl.retheme?.()); kick(); });

  let lastW = 0, rt = 0;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (!lastW) { lastW = w; return; }
    if (Math.abs(w - lastW) < 24) return;
    lastW = w; clearTimeout(rt);
    rt = setTimeout(() => { scenes.forEach((s) => { s.built = false; }); scenes[cur].impl.build(); scenes[cur].built = true; kick(); }, 200);
  }).observe(stage);

  readTheme();
  show(0, false);
})();
