// Meadow set dressing: distant hazy hills, a winding dirt path (the leading line), a weathered fence, utility poles
// with sagging wires, dappled tree shadows and slow cloud shadows sweeping the field.
// Everything on the ground uses one parallax per screen row (parY), the same one the grass blades use, so the path,
// fence and grass slide together during the camera move.
type C2 = CanvasRenderingContext2D;
type RGB = [number, number, number];
const W = 1280, H = 720, PAN = 200;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hx = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lerpC = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const h01 = (x: number, y: number) => { const t = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return t - Math.floor(t); };
function noise1(x: number) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const h = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return h(i) * (1 - u) + h(i + 1) * u;
}

// ground parallax by screen row: far field 0.36 at the tree line .. 1.15 at the bottom (matches the grass layers)
export const parY = (y: number) => y < 592 ? 0.36 + 0.22 * (y - 500) / 92 : 0.58 + 0.57 * (y - 592) / 153;
const groundX = (screenXatHalf: number, y: number) => screenXatHalf + PAN * parY(y) * 0.5;   // designed at mid-move

// ---------- hills ----------
export function hills(): HTMLCanvasElement {
  const c = mk(W + PAN * 0.06 + 60, H), g = c.getContext('2d')!, r = rng(808);
  const ridge = (y0: number, amp: number, col: string, low: string, seed: number, stip: number) => {
    const top = (x: number) => y0 - amp * (0.55 + 0.3 * Math.sin(x * 0.0042 + seed) + 0.25 * Math.sin(x * 0.011 + seed * 2.3) + 0.08 * noise1(x * 0.03 + seed));
    const gr = g.createLinearGradient(0, y0 - amp, 0, 470);
    gr.addColorStop(0, col); gr.addColorStop(1, low);
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 480);
    for (let x = 0; x <= c.width; x += 4) g.lineTo(x, top(x));
    g.lineTo(c.width, 480); g.closePath(); g.fill();
    // sunlit slopes (facing the sun, upper left) and soft forest stipple
    g.save(); g.clip();
    for (let x = 0; x < c.width; x += 6) {
      const sl = top(x + 6) - top(x);
      if (sl > 0.4) { g.fillStyle = `rgba(236,240,226,${Math.min(0.22, sl * 0.08)})`; g.fillRect(x, top(x), 6, 40); }
    }
    for (let i = 0; i < stip; i++) {
      const x = r() * c.width, y = top(x) + 4 + r() * 60;
      g.fillStyle = `rgba(70,100,120,${0.08 + r() * 0.1})`;
      g.beginPath(); g.ellipse(x, y, 3 + r() * 6, 2 + r() * 3, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };
  ridge(352, 52, '#a9bfd6', '#c9d9e4', 1.3, 0);
  ridge(392, 40, '#8eadc4', '#b9cfdc', 4.1, 500);
  g.filter = 'none';
  return c;
}

// ---------- the path ----------
const PY0 = 508, PY1 = 722;
const pf = (y: number) => (y - PY0) / (PY1 - PY0);
const pathXs = (f: number) => 650 + 140 * f + 58 * Math.sin(f * 5.6 + 0.4) * (0.35 + 0.65 * f);   // screen x at mid-move
export const pathX = (y: number) => groundX(pathXs(pf(y)), y);   // ground x (the grass blades' x)
export const pathHW = (y: number) => 2.5 + 135 * Math.pow(Math.max(0, pf(y)), 1.7);
type Stone = [number, number, number, number];
const STONES: Stone[] = (() => { const r = rng(616), s: Stone[] = []; for (let i = 0; i < 170; i++) s.push([Math.pow(r(), 0.65), (r() * 2 - 1) * 0.92, 0.5 + r(), r()]); return s; })();
export function drawPath(g: C2, p: number, ya: number, yb: number) {
  const y0 = Math.max(PY0, ya), y1 = Math.min(PY1, yb);
  for (let y = y0; y < y1; y += 2) {
    const f = pf(y), hw = pathHW(y), x = pathX(y) - PAN * parY(y) * p;
    const l = x - hw * (1 + 0.14 * noise1(y * 0.21)), rr = x + hw * (1 + 0.14 * noise1(y * 0.17 + 5));
    const n = noise1(y * 0.35 + 9) * 0.05;
    g.fillStyle = css(lerpC(lerpC(hx('#d7cba6'), hx('#b39266'), f), [255, 240, 210], n > 0 ? n : 0)); g.fillRect(l, y, rr - l, 2.3);
    if (f > 0.12) {
      const tw = hw * 0.17;
      g.fillStyle = `rgba(232,214,170,${0.55 * f})`;               // two worn wheel tracks, lighter
      g.fillRect(x - hw * 0.5 - tw / 2, y, tw, 2.3); g.fillRect(x + hw * 0.42 - tw / 2, y, tw, 2.3);
      if (noise1(y * 0.08) > -0.3) { g.fillStyle = `rgba(104,146,66,${0.65 * Math.min(1, f * 2)})`; g.fillRect(x - hw * 0.06, y, hw * 0.1, 2.3); }   // grass down the middle
      g.fillStyle = `rgba(92,78,50,${0.22})`;                       // shade where the grass overhangs the edges
      g.fillRect(l, y, hw * 0.08, 2.3); g.fillRect(rr - hw * 0.08, y, hw * 0.08, 2.3);
    }
  }
  for (const [f, u, s, k] of STONES) {
    const y = PY0 + f * (PY1 - PY0);
    if (y < y0 || y >= y1) continue;
    const x = pathX(y) - PAN * parY(y) * p + u * pathHW(y), sz = s * (0.6 + 5.5 * f);
    g.fillStyle = k < 0.5 ? '#9c8a6c' : '#a99a7e'; g.beginPath(); g.ellipse(x, y, sz, sz * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(245,232,200,0.55)'; g.beginPath(); g.ellipse(x - sz * 0.25, y - sz * 0.2, sz * 0.5, sz * 0.25, 0, 0, Math.PI * 2); g.fill();
  }
}
// grass does not grow on the path (a ragged margin of blades still overhangs it)
export const onPath = (x: number, y: number, rnd: number, k = 1) => y >= PY0 && y < PY1 && Math.abs(x - pathX(y)) < pathHW(y) * (0.8 + 0.4 * rnd) * k;

// ---------- fence (right of the path, leading in) ----------
// Wind: loose posts rock a little, the broken rail hangs from one nail and swings, a loose rail rattles, and a faded
// rag tied to the nearest post streams out in the gusts (droops when the air is calm).
type WindAt = (x: number) => number;
const POSTS = Array.from({length: 12}, (_, i) => 0.97 * Math.pow(0.8, i)).filter((f) => f > 0.07);
function post(i: number, p: number, t: number, w: WindAt) {
  const f = POSTS[i], y = PY0 + f * (PY1 - PY0) - 4;
  const xs = lerp(770, 1040, f), x = groundX(xs, y) - PAN * parY(y) * p, G = w(x);
  const loose = h01(i, 7.7) < 0.4 ? 1 : 0.25;                       // some posts sit loose in the ground
  const rock = loose * (0.012 * (G - 0.22) + 0.01 * G * Math.sin(t * (2.6 + h01(i, 1.1)) + i * 1.7));
  return {f, x, y, h: 5 + 118 * f, w: 0.8 + 8.5 * f, lean: (h01(i, 3.3) - 0.5) * 0.14 + rock, G};
}
export function drawFence(g: C2, p: number, ya: number, yb: number, t = 0, w: WindAt = () => 0.22) {
  for (let i = POSTS.length - 1; i >= 0; i--) {
    const P = post(i, p, t, w);
    if (P.y < ya || P.y >= yb) continue;
    const top = (q: typeof P, k: number) => [q.x + Math.sin(q.lean) * q.h * k, q.y - q.h * k] as const;
    // rails to the next (farther) post; one span broken, one rail hanging
    if (i + 1 < POSTS.length) {
      const Q = post(i + 1, p, t, w);
      for (const k of [0.4, 0.8]) {
        if (i === 3 && k === 0.4) continue;
        const [ax, ay] = top(P, k), [bx0, by0] = top(Q, k), hang = i === 6 && k === 0.8;
        let bx = bx0, by = by0;
        if (hang) {
          // hanging from one nail: a pendulum, pushed downwind by the gusts
          const L = Math.hypot(lerp(ax, bx0, 0.55) - ax, P.h * 0.45), a0 = Math.atan2(P.h * 0.45, lerp(ax, bx0, 0.55) - ax);
          const sw = -0.16 * (P.G - 0.22) + 0.14 * P.G * Math.sin(t * 2.3 + 0.6) + 0.04 * Math.sin(t * 5.1);
          bx = ax + Math.cos(a0 + sw) * L; by = ay + Math.sin(a0 + sw) * L;
        }
        if (i === 5 && k === 0.4) by += Math.sin(t * 19) * 0.5 * Math.max(0, P.G - 0.5) * P.w * 0.3;   // a loose rail rattles
        const th = Math.max(0.6, (P.w + Q.w) * 0.22);
        g.strokeStyle = '#6e6254'; g.lineWidth = th; g.lineCap = 'round';
        g.beginPath(); g.moveTo(ax, ay + th * 0.3); g.lineTo(bx, by + th * 0.3); g.stroke();
        g.strokeStyle = '#a99880'; g.lineWidth = th * 0.55;
        g.beginPath(); g.moveTo(ax, ay - th * 0.15); g.lineTo(bx, by - th * 0.15); g.stroke();
      }
    }
    // the post: grey weathered wood, lit side toward the sun (left), dark side right, a split in it
    g.save(); g.translate(P.x, P.y); g.rotate(P.lean);
    g.fillStyle = '#5f554a'; g.fillRect(-P.w / 2, -P.h, P.w, P.h);
    g.fillStyle = '#a3957f'; g.fillRect(-P.w / 2, -P.h, P.w * 0.45, P.h);
    g.fillStyle = '#4c443b'; g.fillRect(-P.w / 2, -P.h, P.w, Math.max(0.6, P.w * 0.25));
    if (P.w > 3) { g.strokeStyle = 'rgba(50,44,38,0.6)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-P.w * 0.1, -P.h * 0.95); g.lineTo(P.w * 0.05, -P.h * 0.6); g.stroke(); }
    if (i === 2) rag(g, P, t);
    g.restore();
  }
}
// a strip of faded red cloth knotted round the post, rippling: a travelling wave down its length, streaming out
// downwind (right) in a gust and hanging down when the air is calm
function rag(g: C2, P: {h: number; w: number; G: number}, t: number) {
  const y0 = -P.h * 0.86, len = P.h * 0.5, n = 14, wd = P.w * 0.55;
  const lift = Math.min(1, Math.max(0, (P.G - 0.3) / 0.9));            // 0 hanging .. 1 straight out
  const base = lerp(1.35, 0.12, lift) + 0.12 * Math.sin(t * 1.7);       // angle from the post (radians below horizontal)
  const top: [number, number][] = [], bot: [number, number][] = [];
  let x = P.w * 0.5, y = y0, a = base;
  for (let k = 0; k <= n; k++) {
    const u = k / n, wave = (0.25 + 0.55 * P.G) * Math.sin(t * (7 + 5 * P.G) - u * 7) * u;
    const ww = wd * (1 - 0.55 * u) * (0.75 + 0.25 * Math.cos(t * 9 - u * 6));
    const nx = -Math.sin(a + wave), ny = Math.cos(a + wave);
    top.push([x - nx * ww / 2, y - ny * ww / 2]); bot.push([x + nx * ww / 2, y + ny * ww / 2]);
    x += Math.cos(a + wave) * len / n; y += Math.sin(a + wave) * len / n;
  }
  g.fillStyle = '#a24a3e'; g.beginPath(); g.moveTo(...top[0]); for (const q of top) g.lineTo(...q); for (const q of [...bot].reverse()) g.lineTo(...q); g.closePath(); g.fill();
  g.fillStyle = 'rgba(236,150,120,0.55)'; g.beginPath(); g.moveTo(...top[0]); for (const q of top) g.lineTo(...q);
  for (let k = n; k >= 0; k--) g.lineTo(lerp(top[k][0], bot[k][0], 0.45), lerp(top[k][1], bot[k][1], 0.45)); g.closePath(); g.fill();
  g.fillStyle = '#6e2f28'; g.fillRect(-P.w / 2 - 0.3, y0 - wd * 0.35, P.w + 0.6, wd * 0.7);   // the knot round the post
}

// ---------- utility poles (left, receding) ----------
// Wind: the poles rock very slightly (tall wood flexes), the wires swing and gallop: each span is a cubic with two
// control points moving on their own phases, so a wave runs along it; the near spans swing most
export function drawPoles(g: C2, p: number, t: number, w: WindAt) {
  const N = 7, pts: {x: number; y: number; h: number; w: number; a: number; G: number}[] = [];
  for (let j = 0; j < N; j++) {
    const d = j / (N - 1), par = lerp(0.3, 0.13, d), y = lerp(512, 452, Math.pow(d, 0.8));
    const xs = lerp(372, 612, Math.pow(d, 0.85)), x = xs + PAN * par * 0.5 - PAN * par * p, G = w(x);
    pts.push({x, y, h: lerp(168, 34, Math.pow(d, 0.65)), w: lerp(4.2, 1.1, d), G, a: 0.006 * (G - 0.22) + 0.004 * G * Math.sin(t * 1.9 + j * 0.8)});
  }
  const arm = (q: typeof pts[0], k: number) => [q.x + Math.sin(q.a) * q.h * 0.9 + k * q.h * 0.17, q.y - q.h * 0.9] as const;
  g.strokeStyle = 'rgba(52,56,66,0.85)';
  for (let j = 0; j < N - 1; j++) {
    const A = pts[j], B = pts[j + 1], G = (A.G + B.G) / 2;
    for (const k of [-1, 0.15, 1]) {
      const [ax, ay] = arm(A, k), [bx, by] = arm(B, k), span = Math.hypot(bx - ax, by - ay), sag = 3 + span * 0.07;
      const ph = j * 1.3 + k * 2.1;
      const s1 = sag * (2 + 0.5 * G * Math.sin(t * 1.5 + ph)), s2 = sag * (2 + 0.5 * G * Math.sin(t * 1.5 + ph - 1.2));
      const d1 = span * 0.05 * G * Math.sin(t * 1.1 + ph), d2 = span * 0.05 * G * Math.sin(t * 1.1 + ph - 0.9);
      g.lineWidth = Math.max(0.5, A.w * 0.22);
      g.beginPath(); g.moveTo(ax, ay);
      g.bezierCurveTo(lerp(ax, bx, 0.33) + d1, lerp(ay, by, 0.33) + s1, lerp(ax, bx, 0.67) + d2, lerp(ay, by, 0.67) + s2, bx, by); g.stroke();
    }
  }
  for (const k of [-1, 0.15, 1]) {   // out of frame toward the camera: the longest, loosest spans
    const [ax, ay] = arm(pts[0], k), G = pts[0].G, ph = k * 2.3;
    g.lineWidth = 1.3; g.beginPath(); g.moveTo(ax, ay);
    g.bezierCurveTo(ax - 170 + 14 * G * Math.sin(t * 1.2 + ph), ay + 62 + 22 * G * Math.sin(t * 1.4 + ph), ax - 340 + 10 * G * Math.sin(t * 1.2 + ph - 1), ay + 66 + 26 * G * Math.sin(t * 1.4 + ph - 1.1), ax - 520, ay + 20);
    g.stroke();
  }
  for (const q of pts) {
    g.save(); g.translate(q.x, q.y); g.rotate(q.a);
    g.fillStyle = '#4b4a50'; g.fillRect(-q.w / 2, -q.h, q.w, q.h);
    g.fillStyle = 'rgba(200,196,186,0.55)'; g.fillRect(-q.w / 2, -q.h, q.w * 0.4, q.h);
    const aw = q.h * 0.2, ah = Math.max(1, q.w * 0.55);
    g.fillStyle = '#45444a'; g.fillRect(-aw, -q.h * 0.9 - ah / 2, aw * 2, ah);
    g.fillStyle = '#d9dcd6';
    for (const k of [-1, 0.15, 1]) g.fillRect(k * q.h * 0.17 - ah * 0.4, -q.h * 0.9 - ah * 1.4, ah * 0.8, ah);
    g.restore();
  }
}

// ---------- shadows ----------
// one dappled shadow, reused under every tree: dark leaf-shaped blobs inside a flat ellipse, with light holes
export function treeShadowTex(): HTMLCanvasElement {
  const c = mk(420, 110), g = c.getContext('2d')!, r = rng(4040);
  for (let i = 0; i < 340; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()), x = 210 + Math.cos(a) * d * 190, y = 55 + Math.sin(a) * d * 44;
    g.fillStyle = `rgba(0,0,0,${0.35 + r() * 0.35})`; g.beginPath(); g.ellipse(x, y, 8 + r() * 18, 4 + r() * 7, 0, 0, Math.PI * 2); g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 70; i++) { const x = 40 + r() * 340, y = 22 + r() * 66; g.fillStyle = `rgba(0,0,0,${0.6 + r() * 0.4})`; g.beginPath(); g.ellipse(x, y, 3 + r() * 7, 2 + r() * 3, 0, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(62,96,112)'; g.fillRect(0, 0, c.width, c.height);
  const o = mk(c.width, c.height), og = o.getContext('2d')!; og.filter = 'blur(3px)'; og.drawImage(c, 0, 0);
  return o;
}
// the cloud shadows on the field, as a ground-plane texture (laid out in perspective each frame)
export function cloudShadowTex(): HTMLCanvasElement {
  const c = mk(2600, 420), g = c.getContext('2d')!, r = rng(9191);
  g.filter = 'blur(22px)';
  for (let k = 0; k < 6; k++) {
    const cx = 200 + k * 430 + r() * 100, cy = 80 + r() * 260;
    for (let i = 0; i < 7; i++) {
      g.fillStyle = 'rgba(104,128,162,0.5)';
      g.beginPath(); g.ellipse(cx + (r() - 0.5) * 220, cy + (r() - 0.5) * 70, 50 + r() * 110, 22 + r() * 40, 0, 0, Math.PI * 2); g.fill();
    }
  }
  return c;
}
export function drawCloudShadows(g: C2, tex: HTMLCanvasElement, p: number, t: number) {
  g.save(); g.globalCompositeOperation = 'multiply';
  const yTop = 446;
  for (let y = yTop; y < H; y += 3) {
    const f = (y - yTop) / (H - yTop), f2 = (y + 3 - yTop) / (H - yTop);
    const sc = 0.22 + 1.8 * Math.pow(f, 1.25);                     // screen px per texture px: perspective
    const v = 420 * Math.pow(f, 0.6), v2 = 420 * Math.pow(f2, 0.6);
    const srcW = W / sc, u = 1300 - t * 16 + (PAN * parY(Math.max(500, y)) * p) / sc - srcW / 2;
    g.drawImage(tex, u, v, srcW, Math.max(0.5, v2 - v), 0, y, W, 3.2);
  }
  g.restore();
}
