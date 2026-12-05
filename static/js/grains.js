/*
 * Synthetic polycrystal for the home page.
 *
 * Johnson–Mehl tessellation: nuclei appear at random times and grow at a
 * constant rate, so each "scan point" belongs to the grain whose front reaches
 * it first. Every grain gets a random orientation (uniform on SO(3), Bunge
 * Euler angles) and is coloured with a cubic inverse-pole-figure key along
 * the sample normal, like an EBSD IPF-Z map.
 */
(() => {
  const fig = document.getElementById("grainmap");
  if (!fig) return;
  const canvas = fig.querySelector(".grain-canvas");
  const readout = fig.querySelector(".grain-readout");
  const ctx = canvas.getContext("2d");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STEP = 3;            // CSS px per scan point
  const CELLS_PER_GRAIN = 650;
  const GROW_MS = 1900;
  const BG = [23, 34, 59];   // unfilled matrix, matches --ink
  const GB = [12, 17, 30];   // grain boundaries

  /* ---------- orientation maths ---------- */
  const deg = (r) => (r * 180) / Math.PI;

  function randomOrientation() {
    // Uniform on SO(3): phi1, phi2 uniform; cos(Phi) uniform.
    const phi1 = Math.random() * 2 * Math.PI;
    const Phi = Math.acos(2 * Math.random() - 1);
    const phi2 = Math.random() * 2 * Math.PI;
    // Sample normal (ND) expressed in the crystal frame: third column of g^T.
    const nd = [Math.sin(phi2) * Math.sin(Phi), Math.cos(phi2) * Math.sin(Phi), Math.cos(Phi)];
    return { euler: [phi1, Phi, phi2], rgb: ipfColor(nd) };
  }

  // Cubic IPF colour: fold into the standard triangle 001-101-111.
  function ipfColor(v) {
    const a = v.map(Math.abs).sort((x, y) => x - y); // k <= h <= l
    const [k, h, l] = a;
    let r = l - h, g = h - k, b = k * Math.SQRT2;
    const m = Math.max(r, g, b) || 1;
    // Slightly deepened so the map reads like a printed figure rather than neon.
    return [r, g, b].map((c) => Math.round(232 * Math.pow(c / m, 0.9)));
  }

  /* ---------- IPF key ---------- */
  function drawKey() {
    const kc = fig.querySelector(".ipf-key canvas");
    if (!kc) return;
    const dpr = window.devicePixelRatio || 1;
    const W = 72, H = 64;
    kc.width = W * dpr; kc.height = H * dpr;
    const k = kc.getContext("2d");
    const img = k.createImageData(kc.width, kc.height);
    const pad = 3 * dpr;
    const scale = (kc.width - 2 * pad) / Math.tan(Math.PI / 8); // 101 sits at tan(22.5°)
    for (let py = 0; py < kc.height; py++) {
      for (let px = 0; px < kc.width; px++) {
        const X = (px - pad) / scale;
        const Y = (kc.height - pad - py) / scale;
        const s = 1 + X * X + Y * Y;
        const x = (2 * X) / s, y = (2 * Y) / s, z = (1 - X * X - Y * Y) / s;
        if (y < 0 || y > x || x > z) continue;
        const [r, g, b] = ipfColor([x, y, z]);
        const i = (py * kc.width + px) * 4;
        img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
      }
    }
    k.putImageData(img, 0, 0);
  }

  /* ---------- microstructure ---------- */
  let state = null;
  let raf = 0;

  function generate() {
    cancelAnimationFrame(raf);
    const rect = canvas.getBoundingClientRect();
    const gw = Math.max(40, Math.round(rect.width / STEP));
    const gh = Math.max(30, Math.round(rect.height / STEP));
    canvas.width = gw;
    canvas.height = gh;

    const perGrain = gw < 220 ? 320 : CELLS_PER_GRAIN; // smaller grains on phones
    const n = Math.max(12, Math.round((gw * gh) / perGrain));
    const grains = [];
    for (let i = 0; i < n; i++) {
      grains.push({
        x: Math.random() * gw,
        y: Math.random() * gh,
        t0: Math.pow(Math.random(), 1.6) * 0.07, // most nuclei early, a few late
        ...randomOrientation(),
      });
    }

    const N = gw * gh;
    const label = new Int32Array(N);
    const arrival = new Float32Array(N);
    const speed = 1 / Math.hypot(gw, gh) * 2.2;  // fraction of "time" per cell

    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let best = Infinity, bi = 0;
        for (let i = 0; i < n; i++) {
          const g = grains[i];
          const t = g.t0 + Math.hypot(x - g.x, y - g.y) * speed;
          if (t < best) { best = t; bi = i; }
        }
        const p = y * gw + x;
        label[p] = bi;
        arrival[p] = best;
      }
    }

    // Base colours with a little intragranular scatter, boundaries in dark ink.
    const base = new Uint8ClampedArray(N * 4);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const p = y * gw + x;
        const l = label[p];
        const edge = (x + 1 < gw && label[p + 1] !== l) || (y + 1 < gh && label[p + gw] !== l);
        const c = edge ? GB : grains[l].rgb;
        const j = edge ? 1 : 0.94 + Math.random() * 0.08;
        base[p * 4] = c[0] * j; base[p * 4 + 1] = c[1] * j; base[p * 4 + 2] = c[2] * j; base[p * 4 + 3] = 255;
      }
    }

    const visible = new Set(label).size;
    const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => arrival[a] - arrival[b]);
    state = { gw, gh, grains, label, arrival, base, order, visible, hover: -1 };

    const frame = ctx.createImageData(gw, gh);
    for (let p = 0; p < N; p++) {
      frame.data[p * 4] = BG[0]; frame.data[p * 4 + 1] = BG[1]; frame.data[p * 4 + 2] = BG[2]; frame.data[p * 4 + 3] = 255;
    }
    state.frame = frame;

    if (reduceMotion) { paintAll(); return; }

    const tMax = arrival[order[N - 1]];
    const start = performance.now();
    let cursor = 0;
    const tick = (now) => {
      const u = Math.min(1, (now - start) / GROW_MS);
      const t = tMax * (1 - Math.pow(1 - u, 2.2)); // ease-out: fast nucleation, slow impingement
      const d = frame.data;
      while (cursor < N && arrival[order[cursor]] <= t) {
        const p = order[cursor++] * 4;
        d[p] = base[p]; d[p + 1] = base[p + 1]; d[p + 2] = base[p + 2];
      }
      ctx.putImageData(frame, 0, 0);
      if (u < 1) raf = requestAnimationFrame(tick);
      else state.done = true;
    };
    raf = requestAnimationFrame(tick);
  }

  function paintAll(highlight = -1) {
    const { base, frame, label } = state;
    const d = frame.data;
    for (let p = 0; p < label.length; p++) {
      const i = p * 4;
      if (highlight >= 0 && label[p] === highlight && base[i] + base[i + 1] + base[i + 2] > 60) {
        d[i] = base[i] + (255 - base[i]) * 0.45;
        d[i + 1] = base[i + 1] + (255 - base[i + 1]) * 0.45;
        d[i + 2] = base[i + 2] + (255 - base[i + 2]) * 0.45;
      } else {
        d[i] = base[i]; d[i + 1] = base[i + 1]; d[i + 2] = base[i + 2];
      }
    }
    ctx.putImageData(frame, 0, 0);
    state.done = true;
  }

  /* ---------- interaction ---------- */
  function onMove(e) {
    if (!state || !state.done) return;
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * state.gw);
    const y = Math.floor(((e.clientY - r.top) / r.height) * state.gh);
    if (x < 0 || y < 0 || x >= state.gw || y >= state.gh) return;
    const g = state.label[y * state.gw + x];
    if (g === state.hover) return;
    state.hover = g;
    paintAll(g);
    const [a, b, c] = state.grains[g].euler.map((v) => deg(v).toFixed(1));
    readout.textContent = `Grain ${g + 1}. Euler angles (Bunge): φ₁ ${a}°, Φ ${b}°, φ₂ ${c}°`;
    readout.classList.add("on");
  }
  function onLeave() {
    if (!state || !state.done) return;
    state.hover = -1;
    paintAll();
    readout.classList.remove("on");
  }

  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerdown", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  fig.querySelector('[data-action="resample"]').addEventListener("click", generate);

  let lastW = 0, resizeTimer = 0;
  new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width);
    if (Math.abs(w - lastW) < 24) return; // ignore tiny changes (scrollbars, mobile toolbars)
    lastW = w;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(generate, state ? 250 : 0);
  }).observe(canvas);

  canvas.style.imageRendering = "pixelated";
  drawKey();
})();
