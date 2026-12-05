/*
 * Microstructure figures shared across the site.
 *
 *  #threeviews  one 2D polycrystal shown as a grain map (spatial), as oriented
 *               unit cells (texture) and as a grain-adjacency graph. Hovering
 *               a grain in any view highlights it in all three.
 *  #multiscale  macro (rolling) -> meso (3D grain cube) -> micro (lattice).
 *               Hovering a grain on the cube shows it and a neighbour as two
 *               lattices meeting at a boundary, with their misorientation.
 *  .page-art    faint static versions used behind page headers.
 *
 * Orientations are uniform on SO(3) (Bunge Euler angles) and coloured with a
 * cubic inverse-pole-figure key along the sample normal.
 */
(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const deg = (r) => (r * 180) / Math.PI;

  /* ---------------- orientation maths ---------------- */
  function randomEuler(rng = Math.random) {
    return [rng() * TAU, Math.acos(2 * rng() - 1), rng() * TAU];
  }
  // Bunge g: rows are the crystal axes expressed in the sample frame.
  function eulerToG([p1, P, p2]) {
    const c1 = Math.cos(p1), s1 = Math.sin(p1), c = Math.cos(P), s = Math.sin(P), c2 = Math.cos(p2), s2 = Math.sin(p2);
    return [
      [c1 * c2 - s1 * s2 * c, s1 * c2 + c1 * s2 * c, s2 * s],
      [-c1 * s2 - s1 * c2 * c, -s1 * s2 + c1 * c2 * c, c2 * s],
      [s1 * s, -c1 * s, c],
    ];
  }
  function ipfColor(g) {
    const v = [g[0][2], g[1][2], g[2][2]].map(Math.abs).sort((a, b) => a - b);
    const [k, h, l] = v;
    const r = l - h, gg = h - k, b = k * Math.SQRT2;
    const m = Math.max(r, gg, b) || 1;
    return [r, gg, b].map((x) => Math.round(235 * Math.pow(x / m, 0.85)));
  }
  // 24 proper rotations of the cube: signed permutation matrices with det +1.
  const CUBIC = (() => {
    const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const out = [];
    for (const p of perms) for (let sx = -1; sx <= 1; sx += 2) for (let sy = -1; sy <= 1; sy += 2) for (let sz = -1; sz <= 1; sz += 2) {
      const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      const sg = [sx, sy, sz];
      for (let i = 0; i < 3; i++) m[i][p[i]] = sg[i];
      const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      if (det > 0) out.push(m);
    }
    return out;
  })();
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const T = (A) => [0, 1, 2].map((i) => [A[0][i], A[1][i], A[2][i]]);
  function misorientation(gA, gB) {
    let best = Infinity;
    const D = mul(gB, T(gA));
    for (const S of CUBIC) {
      const M = mul(S, D);
      const tr = M[0][0] + M[1][1] + M[2][2];
      best = Math.min(best, Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))));
    }
    return deg(best);
  }

  /* ---------------- theme ---------------- */
  let theme = {};
  function readTheme() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    const dark = document.documentElement.dataset.theme === "dark";
    theme = {
      dark,
      ink: v("--ink"), muted: v("--muted"), rule: v("--rule"),
      bg: dark ? [15, 22, 38] : [247, 249, 251],
      gb: dark ? "rgba(6,10,20,0.95)" : "rgba(23,34,59,0.85)",
      marker: v("--marker") || "#e8a33a",
    };
  }
  // Soften IPF colours toward the page so figures sit in the design.
  const tone = (rgb, k = theme.dark ? 0.12 : 0.22) => rgb.map((c, i) => Math.round(c * (1 - k) + theme.bg[i] * k));
  const css = (rgb, a = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

  function fitCanvas(canvas) {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: r.width, h: r.height, dpr };
  }

  /* ---------------- 2D polycrystal ---------------- */
  // Voronoi on a coarse grid with two Lloyd steps, so grains look equiaxed.
  function polycrystal(W, H, n, step = 2) {
    const gw = Math.max(20, Math.round(W / step)), gh = Math.max(20, Math.round(H / step));
    let seeds = Array.from({ length: n }, () => ({ x: Math.random() * gw, y: Math.random() * gh }));
    const label = new Int32Array(gw * gh);
    const assign = () => {
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        let b = 0, bd = Infinity;
        for (let i = 0; i < seeds.length; i++) {
          const d = (x - seeds[i].x) ** 2 + (y - seeds[i].y) ** 2;
          if (d < bd) { bd = d; b = i; }
        }
        label[y * gw + x] = b;
      }
    };
    for (let it = 0; it < 3; it++) {
      assign();
      if (it === 2) break;
      const sx = new Float64Array(n), sy = new Float64Array(n), c = new Float64Array(n);
      for (let p = 0; p < label.length; p++) { const l = label[p]; sx[l] += p % gw; sy[l] += (p / gw) | 0; c[l]++; }
      seeds = seeds.map((s, i) => (c[i] ? { x: sx[i] / c[i], y: sy[i] / c[i] } : s));
    }
    const area = new Float64Array(n), cx = new Float64Array(n), cy = new Float64Array(n);
    const shared = new Map();
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const p = y * gw + x, l = label[p];
      area[l]++; cx[l] += x; cy[l] += y;
      for (const q of [x + 1 < gw ? p + 1 : -1, y + 1 < gh ? p + gw : -1]) {
        if (q < 0 || label[q] === l) continue;
        const a = Math.min(l, label[q]), b = Math.max(l, label[q]), k = a * 4096 + b;
        shared.set(k, (shared.get(k) || 0) + 1);
      }
    }
    const grains = Array.from({ length: n }, (_, i) => {
      const euler = randomEuler();
      const g = eulerToG(euler);
      return {
        id: i, euler, g, rgb: ipfColor(g),
        x: (cx[i] / (area[i] || 1) + 0.5) * (W / gw), y: (cy[i] / (area[i] || 1) + 0.5) * (H / gh),
        area: area[i] / (gw * gh), nbrs: [],
      };
    });
    const edges = [];
    for (const [k, len] of shared) {
      if (len < 3) continue; // ignore point contacts
      const a = Math.floor(k / 4096), b = k % 4096;
      edges.push([a, b]); grains[a].nbrs.push(b); grains[b].nbrs.push(a);
    }
    return { W, H, gw, gh, label, grains, edges };
  }

  function drawSpatial(ctx, m, sel = -1, alpha = 1) {
    const { gw, gh, label, grains } = m;
    const img = new ImageData(gw, gh);
    const gbRGB = theme.dark ? [6, 10, 20] : [23, 34, 59];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const p = y * gw + x, l = label[p];
      const edge = (x + 1 < gw && label[p + 1] !== l) || (y + 1 < gh && label[p + gw] !== l);
      let c = edge ? gbRGB : tone(grains[l].rgb);
      if (!edge && sel >= 0 && l !== sel) c = tone(c, theme.dark ? 0.4 : 0.5);
      img.data.set([c[0], c[1], c[2], Math.round(255 * alpha)], p * 4);
    }
    const off = document.createElement("canvas");
    off.width = gw; off.height = gh;
    off.getContext("2d").putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, m.W, m.H);
  }

  function drawGraph(ctx, m, sel = -1, opts = {}) {
    const { grains, edges } = m;
    const sc = opts.scale || 1;
    ctx.lineCap = "round";
    for (const [a, b] of edges) {
      const on = sel >= 0 && (a === sel || b === sel);
      ctx.strokeStyle = on ? theme.marker : theme.muted;
      ctx.globalAlpha = on ? 1 : sel >= 0 ? 0.25 : 0.6;
      ctx.lineWidth = on ? 2.2 : 1.2;
      ctx.beginPath(); ctx.moveTo(grains[a].x, grains[a].y); ctx.lineTo(grains[b].x, grains[b].y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const g of grains) {
      if (!g.area) continue;
      const r = (3 + Math.sqrt(g.area) * 38) * sc;
      const dim = sel >= 0 && g.id !== sel && !grains[sel].nbrs.includes(g.id);
      ctx.fillStyle = css(tone(g.rgb, dim ? 0.6 : 0.15));
      ctx.beginPath(); ctx.arc(g.x, g.y, g.id === sel ? r * 1.35 : r, 0, TAU); ctx.fill();
      ctx.lineWidth = g.id === sel ? 2.5 : 1;
      ctx.strokeStyle = g.id === sel ? theme.marker : css(theme.dark ? [6, 10, 20] : [23, 34, 59], 0.5);
      ctx.stroke();
    }
  }

  // Unit cells at grain centroids, each rotated by its orientation.
  function cubeScene(m, az, elev) {
    const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(elev), se = Math.sin(elev);
    const proj = (x, y, z) => {
      const x1 = x * ca - y * sa, y1 = x * sa + y * ca;
      return [x1, y1 * ce - z * se, y1 * se + z * ce];
    };
    const L = (() => { const v = [-0.4, 0.5, 0.75]; const n = Math.hypot(...v); return v.map((x) => x / n); })();
    const cubes = [];
    for (const g of m.grains) {
      if (!g.area) continue;
      const s = Math.max(6, Math.sqrt(g.area * m.W * m.H) * 0.42);
      const c = [g.x - m.W / 2, g.y - m.H / 2, s * 0.6];
      const [a, b, cc] = g.g; // crystal axes in sample frame
      const verts = [];
      for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
        const v = [0, 1, 2].map((d) => c[d] + (s / 2) * (i * a[d] + j * b[d] + k * cc[d]));
        verts.push(proj(v[0], v[1], v[2]));
      }
      // faces as vertex indices (i,j,k bits: i=4, j=2, k=1) with their normals
      const faces = [
        [[4, 5, 7, 6], a], [[0, 2, 3, 1], a.map((x) => -x)],
        [[2, 6, 7, 3], b], [[0, 1, 5, 4], b.map((x) => -x)],
        [[1, 3, 7, 5], cc], [[0, 4, 6, 2], cc.map((x) => -x)],
      ].map(([idx, n]) => {
        const pn = proj(n[0], n[1], n[2]);
        const lit = 0.62 + 0.38 * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
        return { idx, facing: pn[2] > 0, lit };
      });
      const center = proj(c[0], c[1], c[2]);
      cubes.push({ g, s, verts, faces, depth: center[2], cx: center[0], cy: center[1] });
    }
    cubes.sort((p, q) => p.depth - q.depth);
    return cubes;
  }
  function drawCubes(ctx, m, w, h, sel = -1, az = 0.5, elev = 0.95) {
    const cubes = cubeScene(m, az, elev);
    const ox = w / 2, oy = h / 2 + 4;
    for (const cb of cubes) {
      const dim = sel >= 0 && cb.g.id !== sel;
      for (const f of cb.faces) {
        if (!f.facing) continue;
        const base = tone(cb.g.rgb, dim ? 0.6 : 0.1).map((x) => Math.round(x * f.lit));
        ctx.fillStyle = css(base);
        ctx.beginPath();
        f.idx.forEach((vi, n) => { const v = cb.verts[vi]; (n ? ctx.lineTo : ctx.moveTo).call(ctx, ox + v[0], oy + v[1]); });
        ctx.closePath(); ctx.fill();
        ctx.lineWidth = cb.g.id === sel ? 1.8 : 0.8;
        ctx.strokeStyle = cb.g.id === sel ? theme.marker : css(theme.dark ? [6, 10, 20] : [23, 34, 59], 0.45);
        ctx.stroke();
      }
    }
    return cubes.map((c) => ({ id: c.g.id, x: ox + c.cx, y: oy + c.cy, r: c.s * 0.7, depth: c.depth }));
  }

  /* ---------------- 2D lattice (micro) ---------------- */
  // Two square lattices meeting along a boundary line through the middle.
  function drawBicrystal(ctx, w, h, A, B, opts = {}) {
    const a = opts.spacing || 18;
    const thA = A.euler[0] % (Math.PI / 2), thB = B.euler[0] % (Math.PI / 2);
    const gbAng = opts.gbAngle ?? 0.35;               // boundary direction
    const nx = Math.cos(gbAng + Math.PI / 2), ny = Math.sin(gbAng + Math.PI / 2);
    const side = (x, y) => (x - w / 2) * nx + (y - h / 2) * ny;
    const span = Math.hypot(w, h);
    const draw = (th, rgb, sgn, hollow) => {
      const c = Math.cos(th), s = Math.sin(th), pts = [];
      const N = Math.ceil(span / a);
      for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
        const x = w / 2 + (i * c - j * s) * a, y = h / 2 + (i * s + j * c) * a;
        if (x < -a || y < -a || x > w + a || y > h + a) continue;
        if (side(x, y) * sgn < a * 0.3) continue;
        pts.push([x, y, i, j]);
      }
      const key = new Map(pts.map((p) => [p[2] + "," + p[3], p]));
      ctx.strokeStyle = css(tone(rgb, 0.1), 0.55); ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const p of pts) for (const [di, dj] of [[1, 0], [0, 1]]) {
        const q = key.get(p[2] + di + "," + (p[3] + dj));
        if (q) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
      }
      ctx.stroke();
      ctx.beginPath();
      for (const p of pts) { ctx.moveTo(p[0] + a * 0.2, p[1]); ctx.arc(p[0], p[1], a * 0.2, 0, TAU); }
      if (hollow) {
        ctx.fillStyle = theme.dark ? "#141d31" : "#f7f9fb"; ctx.fill();
        ctx.strokeStyle = css(tone(rgb, 0.05)); ctx.lineWidth = 2; ctx.stroke();
      } else { ctx.fillStyle = css(tone(rgb, 0.05)); ctx.fill(); }
    };
    draw(thA, A.rgb, 1, false);
    draw(thB, B.rgb, -1, true);
    if (opts.line !== false) {
      ctx.setLineDash([4, 5]); ctx.strokeStyle = theme.muted; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w / 2 - Math.cos(gbAng) * span, h / 2 - Math.sin(gbAng) * span);
      ctx.lineTo(w / 2 + Math.cos(gbAng) * span, h / 2 + Math.sin(gbAng) * span);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }

  /* ================= three views ================= */
  function threeViews(root) {
    const cv = {
      spatial: root.querySelector('[data-view="spatial"] canvas'),
      texture: root.querySelector('[data-view="texture"] canvas'),
      graph: root.querySelector('[data-view="graph"] canvas'),
    };
    const out = root.querySelector(".tv-readout");
    let m = null, sel = -1, az = 0.55, hits = [], size = { w: 0, h: 0 };

    function generate() {
      const r = cv.spatial.getBoundingClientRect();
      size = { w: r.width, h: r.height };
      m = polycrystal(r.width, r.height, Math.max(14, Math.round((r.width * r.height) / 3400)), 2);
      sel = -1;
      render();
    }
    function render() {
      if (!m) return;
      let f = fitCanvas(cv.spatial); drawSpatial(f.ctx, m, sel);
      f = fitCanvas(cv.texture); f.ctx.clearRect(0, 0, f.w, f.h);
      // Cubes live in a scaled copy of the domain so they fit their panel.
      const k = Math.min(f.w / m.W, f.h / m.H) * 0.82;
      const mm = { ...m, W: m.W * k, H: m.H * k, grains: m.grains.map((g) => ({ ...g, x: g.x * k, y: g.y * k })) };
      hits = drawCubes(f.ctx, mm, f.w, f.h, sel, az, 0.98);
      f = fitCanvas(cv.graph); f.ctx.clearRect(0, 0, f.w, f.h); drawGraph(f.ctx, m, sel);
      if (sel >= 0) {
        const g = m.grains[sel];
        const [a, b, c] = g.euler.map((v) => deg(v).toFixed(0));
        out.textContent = `Grain ${sel + 1}: ${(g.area * 100).toFixed(1)}% of the area, ${g.nbrs.length} neighbours, Euler angles (${a}°, ${b}°, ${c}°).`;
      } else {
        out.textContent = `${m.grains.filter((g) => g.area).length} grains and ${m.edges.length} grain boundaries. Hover a grain in any view.`;
      }
    }
    const pos = (e, el) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.spatial.addEventListener("pointermove", (e) => {
      const [x, y] = pos(e, cv.spatial);
      const gx = Math.floor((x / size.w) * m.gw), gy = Math.floor((y / size.h) * m.gh);
      const l = m.label[Math.min(m.gh - 1, Math.max(0, gy)) * m.gw + Math.min(m.gw - 1, Math.max(0, gx))];
      if (l !== sel) { sel = l; render(); }
    });
    cv.graph.addEventListener("pointermove", (e) => {
      const [x, y] = pos(e, cv.graph);
      let b = -1, bd = 26 * 26;
      for (const g of m.grains) { const d = (g.x - x) ** 2 + (g.y - y) ** 2; if (g.area && d < bd) { bd = d; b = g.id; } }
      if (b !== sel) { sel = b; render(); }
    });
    let drag = null;
    cv.texture.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, az }; cv.texture.setPointerCapture(e.pointerId); });
    cv.texture.addEventListener("pointerup", () => { drag = null; });
    cv.texture.addEventListener("pointermove", (e) => {
      if (drag) { az = drag.az + (e.clientX - drag.x) * 0.012; render(); return; }
      const [x, y] = pos(e, cv.texture);
      let b = -1, best = -Infinity;
      for (const h of hits) if ((h.x - x) ** 2 + (h.y - y) ** 2 < h.r * h.r && h.depth > best) { best = h.depth; b = h.id; }
      if (b !== sel) { sel = b; render(); }
    });
    for (const c of Object.values(cv)) c.addEventListener("pointerleave", () => { if (!drag) { sel = -1; render(); } });
    root.querySelector('[data-action="resample"]')?.addEventListener("click", generate);
    document.addEventListener("themechange", () => { readTheme(); render(); });
    onResize(cv.spatial, generate);
  }

  /* ================= multiscale ================= */
  function multiscale(root) {
    const meso = root.querySelector(".ms-meso canvas");
    const micro = root.querySelector(".ms-micro canvas");
    const out = root.querySelector(".ms-readout");
    let seeds = [], faces = [], sel = -1, nbr = -1, layout = null, hover = null;
    const RES = 120;

    function generate() {
      const n = 46;
      seeds = Array.from({ length: n }, () => {
        const euler = randomEuler(), g = eulerToG(euler);
        return { p: [Math.random(), Math.random(), Math.random()], euler, g, rgb: ipfColor(g) };
      });
      // Face parameterisations: (u,v) in [0,1]^2 -> 3D point on the cube surface.
      const defs = [
        { name: "top", shade: 1, at: (u, v) => [u, v, 1] },
        { name: "x1", shade: 0.86, at: (u, v) => [1, u, 1 - v] },
        { name: "y1", shade: 0.72, at: (u, v) => [u, 1, 1 - v] },
      ];
      faces = defs.map((d) => {
        const lab = new Int32Array(RES * RES);
        for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
          const q = d.at((i + 0.5) / RES, (j + 0.5) / RES);
          let b = 0, bd = Infinity;
          for (let s = 0; s < seeds.length; s++) {
            const p = seeds[s].p, dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
            if (dd < bd) { bd = dd; b = s; }
          }
          lab[j * RES + i] = b;
        }
        return { ...d, lab };
      });
      const top = faces[0].lab;
      pick(top[(RES >> 1) * RES + (RES >> 1)], 0.5, 0.5, 0);
    }

    function pick(s, u, v, fi) {
      // Neighbour: the most frequent different label bordering s on that face.
      const lab = faces[fi].lab, count = new Map();
      for (let p = 0; p < lab.length; p++) {
        if (lab[p] !== s) continue;
        const x = p % RES;
        for (const q of [x + 1 < RES ? p + 1 : -1, x > 0 ? p - 1 : -1, p + RES, p - RES]) {
          if (q < 0 || q >= lab.length || lab[q] === s) continue;
          count.set(lab[q], (count.get(lab[q]) || 0) + 1);
        }
      }
      let bn = -1, bc = 0;
      for (const [k, c] of count) if (c > bc) { bc = c; bn = k; }
      sel = s; nbr = bn; hover = { u, v, fi };
      render();
    }

    function render() {
      if (!faces.length) return;
      const f = fitCanvas(meso);
      const { ctx, w, h } = f;
      ctx.clearRect(0, 0, w, h);
      const S = Math.min(w / (2 * 0.866) , h / 2) * 0.9;
      const P = (x, y, z) => [w / 2 + (x - y) * 0.866 * S, h / 2 + ((x + y) * 0.5 - z) * S - S * 0.02];
      const gbRGB = theme.dark ? [6, 10, 20] : [23, 34, 59];
      const frames = [
        [P(0, 0, 1), P(1, 0, 1), P(0, 1, 1)],
        [P(1, 0, 1), P(1, 1, 1), P(1, 0, 0)],
        [P(0, 1, 1), P(1, 1, 1), P(0, 1, 0)],
      ];
      layout = [];
      faces.forEach((face, fi) => {
        const img = new ImageData(RES, RES);
        for (let p = 0; p < RES * RES; p++) {
          const l = face.lab[p], x = p % RES;
          const edge = (x + 1 < RES && face.lab[p + 1] !== l) || (p + RES < RES * RES && face.lab[p + RES] !== l);
          let c = edge ? gbRGB : tone(seeds[l].rgb, 0.12).map((v) => v * face.shade);
          if (!edge && sel >= 0 && l !== sel && l !== nbr) c = tone(c, 0.35);
          img.data.set([c[0], c[1], c[2], 255], p * 4);
        }
        const off = document.createElement("canvas");
        off.width = RES; off.height = RES;
        off.getContext("2d").putImageData(img, 0, 0);
        const [o, e1, e2] = frames[fi];
        const ax = (e1[0] - o[0]) / RES, ay = (e1[1] - o[1]) / RES, bx = (e2[0] - o[0]) / RES, by = (e2[1] - o[1]) / RES;
        ctx.save();
        ctx.setTransform(f.dpr * ax, f.dpr * ay, f.dpr * bx, f.dpr * by, f.dpr * o[0], f.dpr * o[1]);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, 0, 0);
        ctx.restore();
        layout.push({ o, e1: [e1[0] - o[0], e1[1] - o[1]], e2: [e2[0] - o[0], e2[1] - o[1]] });
      });
      // Marker square where the visitor is looking.
      if (hover) {
        const L = layout[hover.fi];
        const x = L.o[0] + hover.u * L.e1[0] + hover.v * L.e2[0], y = L.o[1] + hover.u * L.e1[1] + hover.v * L.e2[1];
        ctx.fillStyle = theme.marker; ctx.strokeStyle = theme.dark ? "#0b1120" : "#17223b"; ctx.lineWidth = 1.5;
        ctx.fillRect(x - 6, y - 6, 12, 12); ctx.strokeRect(x - 6, y - 6, 12, 12);
      }
      // Micro panel.
      const fm = fitCanvas(micro);
      fm.ctx.clearRect(0, 0, fm.w, fm.h);
      if (sel >= 0 && nbr >= 0) {
        drawBicrystal(fm.ctx, fm.w, fm.h, seeds[sel], seeds[nbr], { spacing: Math.max(14, fm.w / 13) });
        out.textContent = `Grain ${sel + 1} (filled atoms) meets grain ${nbr + 1} (open atoms): misorientation ${misorientation(seeds[sel].g, seeds[nbr].g).toFixed(1)}°.`;
      }
    }

    meso.addEventListener("pointermove", (e) => {
      if (!layout) return;
      const r = meso.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      for (let fi = 0; fi < layout.length; fi++) {
        const L = layout[fi];
        const det = L.e1[0] * L.e2[1] - L.e1[1] * L.e2[0];
        const dx = x - L.o[0], dy = y - L.o[1];
        const u = (dx * L.e2[1] - dy * L.e2[0]) / det, v = (L.e1[0] * dy - L.e1[1] * dx) / det;
        if (u >= 0 && u < 1 && v >= 0 && v < 1) {
          const s = faces[fi].lab[Math.floor(v * RES) * RES + Math.floor(u * RES)];
          if (s !== sel) pick(s, u, v, fi);
          else { hover = { u, v, fi }; render(); }
          return;
        }
      }
    });
    root.querySelector('[data-action="resample"]')?.addEventListener("click", generate);
    document.addEventListener("themechange", () => { readTheme(); render(); });
    onResize(meso, () => (faces.length ? render() : generate()));
  }

  /* ================= header art ================= */
  function pageArt(canvas) {
    const kind = canvas.dataset.art;
    let m = null;
    const paint = () => {
      const f = fitCanvas(canvas);
      const { ctx, w, h } = f;
      ctx.clearRect(0, 0, w, h);
      if (!m || Math.abs(m.W - w) > 30) m = polycrystal(w, h, Math.max(10, Math.round((w * h) / 4200)), 3);
      if (kind === "grains") drawSpatial(ctx, m, -1, 1);
      else if (kind === "graph") drawGraph(ctx, m, -1);
      else if (kind === "cubes") drawCubes(ctx, m, w, h, -1, 0.6, 0.95);
      else if (kind === "lattice") drawBicrystal(ctx, w, h, m.grains[0], m.grains[1], { spacing: 20, gbAngle: 1.15, line: false });
    };
    document.addEventListener("themechange", () => { readTheme(); paint(); });
    onResize(canvas, paint);
  }

  /* ---------------- helpers ---------------- */
  function onResize(el, fn) {
    let last = 0, t = 0;
    new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (!w || Math.abs(w - last) < 16) return;
      last = w; clearTimeout(t); t = setTimeout(fn, 120);
    }).observe(el);
  }

  // Shared with the hero slideshow (static/js/hero.js).
  window.Micro = { randomEuler, eulerToG, ipfColor, polycrystal, CUBIC, misorientation };

  readTheme();
  const tv = document.getElementById("threeviews");
  if (tv) threeViews(tv);
  const ms = document.getElementById("multiscale");
  if (ms) multiscale(ms);
  document.querySelectorAll(".page-art").forEach(pageArt);
  void reduceMotion;
})();
