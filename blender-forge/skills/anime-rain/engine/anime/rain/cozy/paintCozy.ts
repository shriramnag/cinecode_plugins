// "Rainy Engawa": an original cozy rain scene for the rain engine (1920 x 1080).
// An old wooden house runs away from the lens on the right: its veranda (engawa), glowing shoji, posts, the dark
// eave overhead with a glass wind chime; on the left a small garden in the rainy season: stepping stones and
// puddles, hydrangeas, a stone lantern, trees, a fence and gate, misty hills dissolving in the rain.
// Everything is painted ONCE at rest, in real 3D (metres, see ../cam.ts), as layers that each have a depth.
// Rain veil: every layer is hazed by its distance, 1 - exp(-Z / visibility).
import {W, H, M, REST, pr, kAt, groundY} from '../cam';
import {hu} from '../rain';
import {buildTree} from '../../tree/paintTree2';
import {SPECIES} from '../../tree/species';
import {plant, HTree, Look, clearBases} from '../../hillside/trees';

type C2 = CanvasRenderingContext2D;
type V = [number, number];
export const PW = W + 2 * M;
export const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
type RGB = [number, number, number];
const hx = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const h2 = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
const mixC = (a: string, b: string, k: number) => { const x = hx(a), y = hx(b); return `#${h2(lerp(x[0], y[0], k))}${h2(lerp(x[1], y[1], k))}${h2(lerp(x[2], y[2], k))}`; };
function vn(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hu(xi, yi, s), b = hu(xi + 1, yi, s), c = hu(xi, yi + 1, s), d = hu(xi + 1, yi + 1, s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
const fbm = (x: number, y: number, s: number, o = 4) => { let t = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { t += a * vn(x * f, y * f, s + i * 17); a *= 0.5; f *= 2.03; } return t / (1 - Math.pow(0.5, o)); };
function poly(g: C2, P: V[]) { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); }
// quads in world space -> paint space
const wallQ = (X: number, Y0: number, Y1: number, Z0: number, Z1: number): V[] => [pr(X, Y0, Z0), pr(X, Y0, Z1), pr(X, Y1, Z1), pr(X, Y1, Z0)];
const flatQ = (Y: number, X0: number, X1: number, Z0: number, Z1: number): V[] => [pr(X0, Y, Z0), pr(X1, Y, Z0), pr(X1, Y, Z1), pr(X0, Y, Z1)];

// ---------- scene constants (metres) ----------
export const VIS = 55;                          // knob: visibility in the rain (shorter = heavier rain)
export const SKYH = '#bcc8c4';                  // horizon haze colour (the rain veil)
export const haze = (Z: number, vis = VIS) => 1 - Math.exp(-Z / vis);
export const HOUSE = {wall: 3.0, deck: 2.0, post: 2.05, eave: 1.55, deckY: 0.55, eaveY: 2.55, wallTop: 2.42, z0: 1.6, z1: 27};
export const POSTS = [2.35, 4.2, 6.05, 7.9, 9.75, 11.6, 13.45, 15.3, 17.15, 19.0, 20.85, 22.7, 24.55, 26.4];
export const BAYS = ['board', 'shoji', 'open', 'shoji', 'shoji', 'board', 'shoji', 'open', 'shoji', 'shoji', 'board', 'shoji', 'shoji', 'board'];
// how warmly each bay glows: the middle bays (centre-right of frame) warmest, the nearest a little less, the far ones fade into the rain
export const bayGlow = (i: number) => { const kind = BAYS[i % BAYS.length]; if (kind === 'board') return 0; const z = (POSTS[i] + POSTS[i + 1]) / 2;
  return (kind === 'open' ? 1 : 0.86) * (z < 4.5 ? 0.78 : z < 12.5 ? 1 : Math.max(0.42, 1 - (z - 12.5) / 22)); };
export const CHIME = {X: 1.47, Z: 4.75, hang: 0.3};
// puddles: world polygons on the ground (centre x, z, radius x, radius z, seed)
export const PUDDLES: [number, number, number, number, number][] = [
  [-0.55, 3.75, 1.05, 0.62, 1], [0.55, 4.6, 0.42, 0.3, 2], [-1.9, 6.6, 0.6, 0.42, 3], [0.2, 8.4, 0.5, 0.45, 4],
  [-2.7, 11.0, 0.7, 0.6, 5], [0.9, 12.5, 0.45, 0.6, 6], [-1.2, 14.6, 0.55, 0.7, 7],
  [-2.6, 4.6, 0.5, 0.3, 8], [-4.1, 8.3, 0.62, 0.36, 9], [-5.3, 6.1, 0.55, 0.3, 10],
];
// the hero: an old stone lantern in the left midground with a candle burning in its fire box
export const LANTERN = {X: -3.0, Z: 7.0, fireY: 1.09, front: 0.09};
function puddlePoly(p: [number, number, number, number, number], n = 40): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 1 + 0.18 * Math.sin(a * 3 + p[4]) + 0.1 * Math.sin(a * 5 + p[4] * 2.3) + 0.06 * Math.sin(a * 9 + p[4] * 4.1);
    out.push([p[0] + Math.cos(a) * p[2] * r, p[1] + Math.sin(a) * p[3] * r]);
  }
  return out;
}
const PPOLY = PUDDLES.map((p) => puddlePoly(p));
function inPoly(P: [number, number][], x: number, z: number) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// the drip trench: a gravel channel under the eave edge holding a thin line of water
export const TRENCH = {x0: 1.38, x1: 1.74};
export function landKind(X: number, Z: number) {
  if (Z < 2.4 || Z > 60) return 0;
  if (X > HOUSE.deck - 0.05 && Z < HOUSE.z1) return 0;            // under the veranda: hidden
  if (X > TRENCH.x0 + 0.04 && X < TRENCH.x1 - 0.06 && Z < HOUSE.z1) return 2;
  for (const s of STONES) if (((X - s[0]) / s[2]) ** 2 + ((Z - s[1]) / s[3]) ** 2 < 1.05) return 3;   // stones first: a stone standing in a puddle is still a stone
  for (let i = 0; i < PUDDLES.length; i++) { const p = PUDDLES[i]; if (Math.abs(X - p[0]) < p[2] * 1.4 && Math.abs(Z - p[1]) < p[3] * 1.4 && inPoly(PPOLY[i], X, Z)) return 2; }
  for (const b of BOULDERS) if (Math.abs(X - b[0]) < b[2] * 0.42 && Math.abs(Z - b[1]) < b[2] * 0.3) return 4;
  return 1;
}
// boulders: x, z, width, height, seed
export const BOULDERS: [number, number, number, number, number][] = [[-4.7, 5.2, 0.9, 0.42, 3], [-4.6, 9.9, 0.6, 0.3, 5], [-5.9, 12.4, 1.1, 0.5, 7]];
export const boulderTop = (X: number, Z: number) => { for (const b of BOULDERS) { const u = (X - b[0]) / (b[2] * 0.5); if (Math.abs(u) < 0.9 && Math.abs(Z - b[1]) < b[2] * 0.3) return b[3] * Math.pow(1 - Math.abs(u) ** 2.3, 0.8); } return 0; };
// rain can't fall under the roof or inside the house
export const roofCull = (X: number, _Y: number, Z: number) => X > HOUSE.eave && Z > HOUSE.z0 - 0.4 && Z < HOUSE.z1 + 0.6;

// ---------- stepping stones ----------
export const STONES: [number, number, number, number, number][] = [];   // x, z, rx, rz, seed
{
  const r = rng(77);
  // a curving path from the lens to the gate: Bezier-ish through these points
  const path: V[] = [[-0.15, 2.6], [-0.95, 5.3], [-0.5, 8.0], [-1.3, 10.6], [-2.1, 13.6], [-2.5, 16.8]];
  for (let s = 0; s < 1; s += 0.05) {
    const f = s * (path.length - 1), i = Math.floor(f), u = f - i, a = path[i], b = path[Math.min(path.length - 1, i + 1)];
    const z = lerp(a[1], b[1], u);
    STONES.push([lerp(a[0], b[0], u) + (r() - 0.5) * 0.18, z, 0.27 + r() * 0.08, 0.21 + r() * 0.06, (r() * 1000) | 0]);
  }
}
function stonePoly(s: [number, number, number, number, number], n = 44): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 1 + 0.12 * Math.sin(a * 2 + s[4]) + 0.08 * Math.sin(a * 3 + s[4] * 1.7) + 0.05 * Math.sin(a * 5 + s[4]) + 0.05 * Math.sin(a * 7 + s[4] * 0.7) + 0.03 * Math.sin(a * 11 + s[4] * 2.1) - 0.08 * Math.pow(hu(i, s[4], 5), 5);
    out.push([s[0] + Math.cos(a) * s[2] * r, s[1] + Math.sin(a) * s[3] * r]);
  }
  return out;
}

export type Sprite = {c: HTMLCanvasElement; x: number; y: number; Z: number; refl?: boolean; key?: number; bob?: [number, number][]; bobR?: number};
// points on a sprite where a heavy drop can knock a leaf or a flower head down (opaque, upper part)
function bobPoints(c: HTMLCanvasElement, n: number, seed: number): [number, number][] {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, r = rng(seed), out: [number, number][] = [];
  for (let i = 0; i < n * 40 && out.length < n; i++) { const x = (r() * c.width) | 0, y = (r() * c.height * 0.7) | 0; if (d[(y * c.width + x) * 4 + 3] > 230) out.push([x, y]); }
  return out;
}
export type Cozy = {
  sky: HTMLCanvasElement; far: Sprite[]; ground: HTMLCanvasElement; reflMask: HTMLCanvasElement;
  wall: HTMLCanvasElement; soffit: HTMLCanvasElement; deck: HTMLCanvasElement; posts: HTMLCanvasElement; eave: HTMLCanvasElement;
  sprites: Sprite[]; trees: {T: HTree; Z: number; flat: Sprite}[]; fg: Sprite[];
};

// ---------- sky + hills ----------
function paintSky() {
  const c = mk(PW, H), g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, REST.cy + 40);
  gr.addColorStop(0, '#8c9da0'); gr.addColorStop(0.55, '#a9b7b5'); gr.addColorStop(1, SKYH);
  g.fillStyle = gr; g.fillRect(0, 0, PW, H);
  // low, heavy rain clouds: soft masses, a touch darker underneath
  const r = rng(11); g.filter = 'blur(26px)';
  for (let i = 0; i < 60; i++) {
    const x = r() * PW, y = r() * REST.cy * 0.85, rx = 160 + r() * 360, ry = rx * (0.22 + r() * 0.14);
    g.fillStyle = r() < 0.55 ? 'rgba(112,128,134,0.32)' : 'rgba(214,222,218,0.28)';
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  }
  g.filter = 'none';
  return c;
}
// a hazy ridge of forest at depth Z: a ragged top edge of little crowns
function paintRidge(Z: number, yAbove: number, seed: number, col: string, amp: number) {
  const c = mk(PW, H), g = c.getContext('2d')!, k = kAt(Z), base = groundY(Z), r = rng(seed);
  const top = (x: number) => base - yAbove * k * (0.55 + 0.45 * fbm(x * 0.0016, 0.3, seed, 3)) - amp * (fbm(x * 0.006, 1.7, seed + 3, 3) - 0.5);
  g.fillStyle = col; g.beginPath(); g.moveTo(0, base + 2);
  for (let x = 0; x <= PW; x += 6) g.lineTo(x, top(x));
  g.lineTo(PW, base + 2); g.closePath(); g.fill();
  // crowns along the edge
  for (let x = 0; x < PW; x += 5 + r() * 8) { const rr = (0.5 + r()) * Math.max(2.5, k * 2.2); g.beginPath(); g.arc(x, top(x) + rr * 0.4, rr, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-atop';
  const hz = g.createLinearGradient(0, base - yAbove * k, 0, base + 10); hz.addColorStop(0, 'rgba(188,200,196,0)'); hz.addColorStop(1, 'rgba(188,200,196,0.55)');
  g.fillStyle = hz; g.fillRect(0, 0, PW, H);
  g.fillStyle = SKYH; g.globalAlpha = haze(Z) * 0.9; g.fillRect(0, 0, PW, H);
  return c;
}

// ---------- the ground ----------
function paintGround() {
  const c = mk(PW, H), g = c.getContext('2d')!, m = mk(PW, H), mg = m.getContext('2d')!;
  const y0 = REST.cy - 2;
  // base: wet dark earth and moss, lighter and hazier toward the horizon
  const id = g.createImageData(PW, H), d = id.data;
  for (let y = y0; y < H; y++) {
    const Z = REST.f * REST.h / Math.max(0.5, y - REST.cy), kk = REST.f / Z, hz = haze(Z);
    for (let x = 0; x < PW; x++) {
      const X = (x - M - REST.cx) / kk;
      const moss = fbm(X * 0.9, Z * 0.9, 5, 4), grit = hu(x, y, 3), det = fbm(X * 6, Z * 6, 9, 2);
      const near = clamp((y - REST.cy - 120) / 480);                            // the near ground is darker (depth)
      let r0 = lerp(78, 52, near), g0 = lerp(76, 52, near), b0 = lerp(66, 46, near);   // wet earth
      const mo = clamp((moss - 0.5) * 3.4) * clamp(1 - Math.abs(X + 1.2) / 9);    // moss patches, mostly in the garden
      r0 = lerp(r0, 52, mo); g0 = lerp(g0, 74, mo); b0 = lerp(b0, 44, mo);
      const mud = clamp((fbm(X * 0.55 + 3, Z * 0.55, 41, 3) - 0.54) * 4) * (1 - mo);          // dark wet mud
      r0 = lerp(r0, 40, mud * 0.85); g0 = lerp(g0, 34, mud * 0.85); b0 = lerp(b0, 29, mud * 0.85);
      const v = (det - 0.5) * 26 + (grit - 0.5) * 14 * clamp(kk / 300);
      r0 += v; g0 += v; b0 += v * 0.9;
      // under the eave / veranda: dry, dark and sheltered
      if (X > HOUSE.eave - 0.05 && Z < HOUSE.z1 + 0.5) { const k2 = clamp((X - HOUSE.eave + 0.05) / 0.5); r0 = lerp(r0, 46, k2); g0 = lerp(g0, 42, k2); b0 = lerp(b0, 38, k2); }
      const i = (y * PW + x) * 4;
      d[i] = lerp(r0, 188, hz); d[i + 1] = lerp(g0, 200, hz); d[i + 2] = lerp(b0, 196, hz); d[i + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  // reflectivity: everything is a little wet (a weak sheen, more toward the distance: Fresnel), puddles a lot
  const rid = mg.createImageData(PW, H), rd = rid.data;
  for (let y = y0; y < H; y++) {
    const Z = REST.f * REST.h / Math.max(0.5, y - REST.cy), kk = REST.f / Z;
    for (let x = 0; x < PW; x++) {
      const X = (x - M - REST.cx) / kk, moss = clamp((fbm(X * 0.9, Z * 0.9, 5, 4) - 0.5) * 3.4) * clamp(1 - Math.abs(X + 1.2) / 9);
      const mud = clamp((fbm(X * 0.55 + 3, Z * 0.55, 41, 3) - 0.54) * 4) * (1 - moss);
      const sheen = (0.12 + 0.26 * clamp(Z / 30) + 0.16 * clamp((fbm(X * 1.4, Z * 1.4, 21, 3) - 0.45) * 3) + 0.3 * mud) * (1 - 0.75 * moss);
      const dry = X > HOUSE.eave - 0.02 && Z < HOUSE.z1 + 0.5;
      const i = (y * PW + x) * 4; rd[i] = rd[i + 1] = rd[i + 2] = 255; rd[i + 3] = dry ? 0 : 255 * clamp(sheen);
    }
  }
  mg.putImageData(rid, 0, 0);
  // the drip trench: dark wet gravel channel with a thread of water under the eave edge
  const tr = (x0: number, x1: number) => poly(g, [pr(x0, 0, HOUSE.z0), pr(x1, 0, HOUSE.z0), pr(x1, 0, HOUSE.z1), pr(x0, 0, HOUSE.z1)]);
  g.fillStyle = '#34352f'; tr(TRENCH.x0 - 0.08, TRENCH.x1 + 0.1); g.fill();
  const rr = rng(31);
  for (let z = HOUSE.z0; z < HOUSE.z1; z += 0.035 + 0.04 * (z / 10)) {             // gravel
    for (let j = 0; j < 3; j++) {
      const X = lerp(TRENCH.x0 - 0.06, TRENCH.x1 + 0.08, rr()), [x, y] = pr(X, 0, z + rr() * 0.05), kk = kAt(z), s = 0.022 * kk * (0.6 + rr() * 0.6);
      if (s < 0.6) continue;
      g.fillStyle = mixC('#3c3e38', '#5a5c55', rr()); g.beginPath(); g.ellipse(x, y, s, s * (0.35 + rr() * 0.25), rr() * 0.6 - 0.3, 0, Math.PI * 2); g.fill();
      if (rr() < 0.4) { g.fillStyle = 'rgba(190,204,206,0.16)'; g.beginPath(); g.ellipse(x - s * 0.2, y - s * 0.15, s * 0.4, s * 0.1, 0, 0, Math.PI * 2); g.fill(); }
    }
  }
  g.fillStyle = '#26292a'; tr(TRENCH.x0 + 0.03, TRENCH.x1 - 0.05); g.fill();
  mg.fillStyle = 'rgba(255,255,255,0.85)'; poly(mg, [pr(TRENCH.x0 + 0.03, 0, HOUSE.z0), pr(TRENCH.x1 - 0.05, 0, HOUSE.z0), pr(TRENCH.x1 - 0.05, 0, HOUSE.z1), pr(TRENCH.x0 + 0.03, 0, HOUSE.z1)]); mg.fill();
  // puddles: dark, smooth, ringed by a slightly darker wet edge; strongly reflective
  PPOLY.forEach((P) => {
    const pts = P.map(([X, Z]) => pr(X, 0, Z));
    g.save(); g.filter = 'blur(3px)'; poly(g, pts); g.lineWidth = 10; g.strokeStyle = 'rgba(40,42,36,0.5)'; g.stroke(); g.restore();
    g.fillStyle = '#2a2e2e'; poly(g, pts); g.fill();
    mg.fillStyle = 'rgba(255,255,255,0.92)'; poly(mg, pts); mg.fill();
  });
  // stepping stones: raised a few cm; wet tops catch the sky, the far rim shines
  const order = [...STONES].sort((a, b) => b[1] - a[1]);
  for (const s of order) {
    const P = stonePoly(s), top = P.map(([X, Z]) => pr(X, 0.09, Z)), bot = P.map(([X, Z]) => pr(X, 0, Z)), kk = kAt(s[1]), hz = haze(s[1]);
    // contact shade: wet ground darkens where the stone sits
    { const b0 = bot.reduce((a, p) => a + p[0], 0) / bot.length, b1 = bot.reduce((a, p) => a + p[1], 0) / bot.length, ag = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      ag.addColorStop(0, 'rgba(12,16,12,0.5)'); ag.addColorStop(1, 'rgba(12,16,12,0)');
      g.save(); g.translate(b0, b1 + s[3] * kk * 0.08); g.scale(s[2] * kk * 1.35, s[3] * kk * 0.75); g.fillStyle = ag; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); }
    // moss tucked around the foot
    { const rm = rng(s[4] + 3); for (let j = 0; j < 14; j++) { const a = rm() * Math.PI * 2, [mx, my] = pr(s[0] + Math.cos(a) * s[2] * (1.0 + rm() * 0.2), 0, s[1] + Math.sin(a) * s[3] * (1.0 + rm() * 0.2));
      g.fillStyle = mixC(rm() < 0.5 ? '#2f4628' : '#3e5a30', SKYH, hz * 0.8); g.beginPath(); g.ellipse(mx, my, kk * (0.04 + rm() * 0.05), kk * (0.012 + rm() * 0.012), 0, 0, Math.PI * 2); g.fill(); } }
    // side band
    g.fillStyle = mixC('#2f312e', SKYH, hz * 0.8); poly(g, bot); g.fill();
    g.beginPath(); for (let i = 0; i < P.length; i++) { const a = bot[i], b = top[i]; g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.lineWidth = 2; g.strokeStyle = mixC('#2f312e', SKYH, hz * 0.8); g.stroke();
    const cx = top.reduce((a, p) => a + p[0], 0) / top.length, cy = top.reduce((a, p) => a + p[1], 0) / top.length;
    const sg = g.createLinearGradient(0, cy + s[3] * kk * 0.5, 0, cy - s[3] * kk * 0.5);
    sg.addColorStop(0, mixC('#4a4e4a', SKYH, hz * 0.8)); sg.addColorStop(1, mixC('#6a7274', SKYH, hz * 0.8));
    g.fillStyle = sg; poly(g, top); g.fill();
    // mottled lichen
    g.save(); poly(g, top); g.clip();
    const r2 = rng(s[4]);
    for (let i = 0; i < 9; i++) { g.fillStyle = r2() < 0.5 ? 'rgba(70,84,60,0.22)' : 'rgba(150,160,150,0.16)'; g.beginPath(); g.ellipse(cx + (r2() - 0.5) * s[2] * kk * 1.4, cy + (r2() - 0.5) * s[3] * kk * 0.4, s[2] * kk * (0.15 + r2() * 0.25), s[3] * kk * 0.1, 0, 0, Math.PI * 2); g.fill(); }
    g.restore();
    // soaked tops: a soft gloss of the sky on the far half
    { g.save(); poly(g, top); g.clip(); const gl = g.createLinearGradient(0, cy - s[3] * kk * 0.5, 0, cy + s[3] * kk * 0.3); gl.addColorStop(0, `rgba(214,226,230,${0.34 * (1 - hz)})`); gl.addColorStop(1, 'rgba(214,226,230,0)');
      g.fillStyle = gl; g.fillRect(cx - s[2] * kk * 1.5, cy - s[3] * kk, s[2] * kk * 3, s[3] * kk * 2); g.restore(); }
    // the far rim catches the sky: a thin bright crescent
    g.save(); g.lineWidth = Math.max(0.8, kk * 0.006); g.strokeStyle = `rgba(222,232,232,${0.55 * (1 - hz)})`; g.lineCap = 'round';
    g.beginPath(); let first = true;
    for (let i = 0; i < P.length; i++) { const a = (i / P.length) * Math.PI * 2; if (Math.sin(a) < 0.35) { first = true; continue; } const p = top[i]; if (first) { g.moveTo(p[0], p[1]); first = false; } else g.lineTo(p[0], p[1]); }
    g.stroke(); g.restore();
    mg.save(); mg.globalCompositeOperation = 'destination-out'; mg.fillStyle = 'rgba(0,0,0,0.92)'; poly(mg, top); mg.fill(); mg.restore();
  }
  // moss tufts along the path and the trench edge
  const r3 = rng(55);
  for (let i = 0; i < 900; i++) {
    const s = STONES[(r3() * STONES.length) | 0], a = r3() * Math.PI * 2, X = s[0] + Math.cos(a) * s[2] * (1.15 + r3() * 0.5), Z = s[1] + Math.sin(a) * s[3] * (1.15 + r3() * 0.5);
    if (landKind(X, Z) === 2 || [0.04, 0.12, 0.22, 0.35, 0.5].some((d) => landKind(X, Z + d) === 2 || STONES.some((st) => ((X - st[0]) / (st[2] * 1.25)) ** 2 + ((Z + d - st[1]) / (st[3] * 1.3)) ** 2 < 1))) continue;   // never rising over a stone or a puddle behind it
    const [x, y] = pr(X, 0, Z), kk = kAt(Z), hgt = 0.04 * kk * (0.5 + r3());
    if (hgt < 0.8) continue;
    g.strokeStyle = mixC(r3() < 0.5 ? '#3d5a34' : '#56743f', SKYH, haze(Z) * 0.8); g.lineWidth = Math.max(0.6, kk * 0.003);
    g.beginPath(); for (let j = 0; j < 3; j++) { g.moveTo(x + (j - 1) * hgt * 0.25, y); g.quadraticCurveTo(x + (j - 1) * hgt * 0.4, y - hgt * 0.6, x + (j - 1) * hgt * 0.6 + hgt * 0.15, y - hgt); } g.stroke();
  }
  // fallen leaves: soaked, dull, lying flat (some floating on the puddles)
  const r4 = rng(4141);
  for (let i = 0; i < 340; i++) {
    const Z = 2.4 + Math.pow(r4(), 1.25) * 14, X = 1.3 - r4() * (2.6 + Z * 0.62);
    if (X > TRENCH.x0 - 0.1) continue;
    const [x, y] = pr(X, 0, Z), kk = kAt(Z), fs = Math.min(0.6, REST.h / Z), sz = kk * (0.022 + r4() * 0.02), a = r4() * Math.PI;
    if (sz < 0.7) continue;
    const col = mixC(['#5e4f2a', '#6a3f22', '#454f26', '#523422', '#6b5b33'][(r4() * 5) | 0], SKYH, haze(Z) * 0.85);
    g.save(); g.translate(x, y); g.scale(1, fs); g.rotate(a);
    g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, sz, sz * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(20,16,10,0.4)'; g.lineWidth = Math.max(0.4, sz * 0.08); g.beginPath(); g.moveTo(-sz, 0); g.lineTo(sz, 0); g.stroke();
    g.strokeStyle = `rgba(200,212,214,${0.25 * (1 - haze(Z))})`; g.beginPath(); g.ellipse(0, 0, sz * 0.9, sz * 0.36, 0, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
    g.restore();
    mg.save(); mg.globalCompositeOperation = 'destination-out'; mg.translate(x, y); mg.scale(1, fs); mg.rotate(a); mg.beginPath(); mg.ellipse(0, 0, sz, sz * 0.42, 0, 0, Math.PI * 2); mg.fill(); mg.restore();
  }
  return {c, m};
}

// ---------- the house (one canvas per plane; drawn as columns so each column has its own depth) ----------
function paintWall() {
  const c = mk(PW, H), g = c.getContext('2d')!, X = HOUSE.wall, Y0 = HOUSE.deckY, Y1 = HOUSE.wallTop, r = rng(91);
  // bays between the wall posts; open, glowing shoji, or dark boards
  const kinds = BAYS;
  for (let i = 0; i < POSTS.length - 1; i++) {
    const za = POSTS[i] + 0.1, zb = POSTS[i + 1] - 0.1, kind = kinds[i % kinds.length], hz = haze((za + zb) / 2) * 0.85, gw = bayGlow(i);
    const Q = wallQ(X, Y0, Y1, za, zb);
    if (kind === 'board') {
      g.fillStyle = mixC('#4a3b2f', SKYH, hz); poly(g, Q); g.fill();
      for (let z = za; z < zb; z += 0.16) {                                  // vertical boards with battens
        const [x0, y0] = pr(X, Y0, z), [x1, y1] = pr(X, Y1, z);
        g.strokeStyle = mixC(r() < 0.5 ? '#3a2e25' : '#5b4a3b', SKYH, hz); g.lineWidth = Math.max(0.7, kAt(z) * 0.012);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
      continue;
    }
    // transom band above the doors
    const yt = 2.12;
    g.fillStyle = mixC('#3d3027', SKYH, hz); poly(g, wallQ(X, yt, Y1, za, zb)); g.fill();
    if (kind === 'open') {
      // a slid-open bay: the warm room inside (lamp glow, tatami edge), the paper panel pushed to one side
      const mid = lerp(za, zb, 0.5);
      g.fillStyle = mixC('#2c2119', SKYH, hz * 0.6); poly(g, wallQ(X, Y0, yt, za, mid)); g.fill();
      const [lx, ly] = pr(X, 1.25, lerp(za, mid, 0.45)), kk = kAt(mid);
      const lg = g.createRadialGradient(lx, ly, 0, lx, ly, kk * 0.75); lg.addColorStop(0, `rgba(240,170,96,${0.72 * gw})`); lg.addColorStop(0.4, `rgba(196,112,50,${0.38 * gw})`); lg.addColorStop(1, 'rgba(120,60,30,0)');
      g.save(); poly(g, wallQ(X, Y0, yt, za, mid)); g.clip(); g.fillStyle = lg; g.fillRect(lx - kk, ly - kk, kk * 2, kk * 2);
      g.fillStyle = 'rgba(150,130,70,0.55)'; poly(g, wallQ(X, Y0, Y0 + 0.08, za, mid)); g.fill();   // tatami edge
      g.restore();
      shoji(g, X, Y0, yt, mid, zb, hz, gw);
    } else shoji(g, X, Y0, yt, za, zb, hz, gw * (0.92 + 0.08 * r()));
  }
  // wall posts at the bay ends
  for (const z of POSTS) { const hz = haze(z) * 0.85; g.fillStyle = mixC('#3b2e24', SKYH, hz); poly(g, wallQ(X, Y0, Y1, z - 0.1, z + 0.1)); g.fill();
    for (let i = 0; i < 4; i++) { const zz = z - 0.08 + r() * 0.16, a = pr(X - 0.01, Y0, zz), b = pr(X - 0.01, Y1, zz); g.strokeStyle = r() < 0.5 ? `rgba(16,12,9,${0.35 * (1 - hz)})` : `rgba(110,90,70,${0.2 * (1 - hz)})`; g.lineWidth = Math.max(0.5, kAt(z) * 0.004); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } }
  // the overhang's shadow on the top of the wall: cool and deep, fading down
  for (let i = 0; i < POSTS.length - 1; i++) {
    const za = POSTS[i], zb = POSTS[i + 1], zm = (za + zb) / 2, [x0, y0] = pr(X, Y1, zm), [, y1] = pr(X, Y1 - 0.55, zm);
    const sg = g.createLinearGradient(x0, y0, x0, y1); sg.addColorStop(0, `rgba(18,22,34,${0.6 * (1 - haze(zm))})`); sg.addColorStop(1, 'rgba(18,22,34,0)');
    g.fillStyle = sg; poly(g, wallQ(X, Y1 - 0.55, Y1, za, zb)); g.fill();
  }
  return c;
}
function shoji(g: C2, X: number, Y0: number, Y1: number, za: number, zb: number, hz: number, glow: number) {
  const Q = wallQ(X, Y0, Y1, za, zb), kk = kAt((za + zb) / 2);
  // paper lit from behind by a lamp low in the room: brightest low-middle, falling off upward and to the edges
  const [lx, ly] = pr(X, Y0 + (Y1 - Y0) * 0.36, lerp(za, zb, 0.45));
  const pg = g.createRadialGradient(lx, ly, 0, lx, ly, kk * 1.35);
  pg.addColorStop(0, mixC(mixC('#6e4c30', '#dea866', glow), SKYH, hz * 0.35)); pg.addColorStop(0.5, mixC(mixC('#553a26', '#b47c46', glow), SKYH, hz * 0.4)); pg.addColorStop(1, mixC(mixC('#3a281c', '#6c4a30', glow), SKYH, hz * 0.45));
  g.fillStyle = pg; poly(g, Q); g.fill();
  g.save(); poly(g, Q); g.clip();
  // the room behind the paper: a tall cabinet and a low table, softened by the paper
  const rr = rng(((za * 100) | 0) + 7);
  g.filter = `blur(${Math.max(1, kk * 0.06).toFixed(1)}px)`;
  g.fillStyle = `rgba(66,34,14,${0.22 + 0.2 * glow})`; poly(g, wallQ(X, Y0, Y0 + 1.0 + rr() * 0.2, lerp(za, zb, 0.66 + rr() * 0.1), lerp(za, zb, 0.92))); g.fill();
  if (glow > 0.9) {                                                     // the warmest rooms: a vase with a bare branch, and a hanging scroll
    const vz = lerp(za, zb, 0.3 + rr() * 0.1), [vx, vy] = pr(X, Y0 + 0.34, vz), vk = kAt(vz);
    g.fillStyle = 'rgba(58,28,10,0.42)'; g.beginPath(); g.ellipse(vx, vy - vk * 0.1, vk * 0.06, vk * 0.11, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(58,28,10,0.38)'; g.lineWidth = Math.max(1, vk * 0.012); g.beginPath(); g.moveTo(vx, vy - vk * 0.2); g.quadraticCurveTo(vx - vk * 0.05, vy - vk * 0.45, vx + vk * 0.12, vy - vk * 0.62); g.moveTo(vx, vy - vk * 0.32); g.lineTo(vx - vk * 0.14, vy - vk * 0.46); g.stroke();
    g.fillStyle = 'rgba(66,34,14,0.26)'; poly(g, wallQ(X, Y0 + 0.75, Y0 + 1.4, lerp(za, zb, 0.52), lerp(za, zb, 0.6))); g.fill();
  }
  g.fillStyle = 'rgba(78,44,20,0.2)'; poly(g, wallQ(X, Y0 + 0.18, Y0 + 0.34, lerp(za, zb, 0.12), lerp(za, zb, 0.5))); g.fill();
  g.filter = 'none';
  for (let i = 0; i < 40; i++) { const [px, py] = pr(X, Y0 + rr() * (Y1 - Y0), za + rr() * (zb - za)); g.fillStyle = rr() < 0.5 ? 'rgba(120,80,40,0.06)' : 'rgba(255,240,210,0.06)'; g.beginPath(); g.ellipse(px, py, kk * 0.12 * rr(), kk * 0.03, 0, 0, Math.PI * 2); g.fill(); }
  const tg = g.createLinearGradient(0, pr(X, Y1, za)[1], 0, pr(X, Y0, za)[1]); tg.addColorStop(0, 'rgba(60,34,16,0.4)'); tg.addColorStop(0.35, 'rgba(60,34,16,0)'); tg.addColorStop(0.85, 'rgba(60,34,16,0)'); tg.addColorStop(1, 'rgba(60,34,16,0.25)');
  g.fillStyle = tg; g.fillRect(0, 0, PW, H);
  // the paper sits back behind its frame: a soft shadow just inside the top rail and the far stile
  const fw = 0.055;
  const s1 = wallQ(X, Y1 - fw - 0.09, Y1 - fw, za, zb), sg = g.createLinearGradient(0, s1[3][1], 0, s1[0][1]); sg.addColorStop(0, 'rgba(40,22,10,0.45)'); sg.addColorStop(1, 'rgba(40,22,10,0)');
  g.fillStyle = sg; poly(g, s1); g.fill();
  const a0 = pr(X, Y0, zb - fw), a1 = pr(X, Y0, zb - fw - 0.07), sg2 = g.createLinearGradient(a0[0], 0, a1[0], 0); sg2.addColorStop(0, 'rgba(40,22,10,0.4)'); sg2.addColorStop(1, 'rgba(40,22,10,0)');
  g.fillStyle = sg2; poly(g, wallQ(X, Y0, Y1, zb - fw - 0.07, zb - fw)); g.fill();
  g.restore();
  // kumiko lattice: thin bars
  g.strokeStyle = mixC('#5e4636', SKYH, hz * 0.7);
  for (let z = za; z <= zb + 1e-3; z += (zb - za) / 6) { const [x0, y0] = pr(X, Y0, z), [x1, y1] = pr(X, Y1, z); g.lineWidth = Math.max(0.6, kAt(z) * 0.012); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  for (let y = Y0; y <= Y1 + 1e-3; y += (Y1 - Y0) / 7) { const [x0, y0] = pr(X, y, za), [x1, y1] = pr(X, y, zb); g.lineWidth = Math.max(0.6, kAt(za) * 0.01); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  // thick outer frame (kamachi) standing proud of the paper, a wide bottom rail, the wooden track (shikii) below
  const fr = mixC('#3a2c22', SKYH, hz * 0.8), fq = (y0: number, y1: number, a: number, b: number) => { g.fillStyle = fr; poly(g, wallQ(X - 0.015, y0, y1, a, b)); g.fill(); };
  fq(Y1 - fw, Y1, za, zb); fq(Y0, Y0 + 0.2, za, zb); fq(Y0, Y1, za, za + fw); fq(Y0, Y1, zb - fw, zb);
  const ed = (y: number, a: number, b: number, col: string, lw: number) => { const p0 = pr(X - 0.016, y, a), p1 = pr(X - 0.016, y, b); g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); };
  ed(Y1 - fw, za + fw, zb - fw, `rgba(20,12,8,${0.6 * (1 - hz)})`, Math.max(0.6, kk * 0.006));
  ed(Y0 + 0.2, za + fw, zb - fw, `rgba(196,160,118,${0.35 * (1 - hz)})`, Math.max(0.5, kk * 0.004));
  g.fillStyle = mixC('#1c1612', SKYH, hz * 0.8); poly(g, wallQ(X - 0.02, Y0 - 0.03, Y0 + 0.012, za, zb)); g.fill();
  ed(Y0 + 0.012, za, zb, `rgba(150,150,140,${0.3 * (1 - hz)})`, Math.max(0.5, kk * 0.003));
}
function paintSoffit() {
  const c = mk(PW, H), g = c.getContext('2d')!;
  // the underside of the roof: between the eave edge (near, high) and the top of the wall (far, lower)
  const z0 = HOUSE.z0, z1 = HOUSE.z1 + 0.6;
  const P: V[] = [pr(HOUSE.eave, HOUSE.eaveY, z0), pr(HOUSE.eave, HOUSE.eaveY, z1), pr(HOUSE.wall, HOUSE.wallTop, z1), pr(HOUSE.wall, HOUSE.wallTop, z0)];
  const gr = g.createLinearGradient(P[0][0], P[0][1], P[3][0], P[3][1]); gr.addColorStop(0, '#3e3229'); gr.addColorStop(1, '#271f19');
  g.fillStyle = gr; poly(g, P); g.fill();
  // rafters running from the eave to the wall, lit faintly from below by the wet ground
  for (let z = z0 + 0.1; z < z1; z += 0.42) {
    const hz = haze(z) * 0.85, a = pr(HOUSE.eave, HOUSE.eaveY - 0.02, z), b = pr(HOUSE.wall, HOUSE.wallTop, z), kk = kAt(z);
    g.lineCap = 'butt';
    g.strokeStyle = mixC('#20190f', SKYH, hz * 0.6); g.lineWidth = Math.max(1, kk * 0.07); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    g.strokeStyle = mixC('#5c4a3a', SKYH, hz * 0.6); g.lineWidth = Math.max(0.6, kk * 0.018); g.beginPath(); g.moveTo(a[0], a[1] + kk * 0.02); g.lineTo(b[0], b[1] + kk * 0.02); g.stroke();
  }
  // the beam (keta) on top of the veranda posts
  const B: V[] = [pr(HOUSE.post, 2.43, z0), pr(HOUSE.post, 2.43, z1), pr(HOUSE.post, 2.25, z1), pr(HOUSE.post, 2.25, z0)];
  g.fillStyle = '#3a2d22'; poly(g, B); g.fill();
  g.strokeStyle = 'rgba(140,116,90,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(B[3][0], B[3][1]); g.lineTo(B[2][0], B[2][1]); g.stroke();
  // deep, cool shadow under the overhang (against the warm doors and the bright drips)
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(150,158,176)'; poly(g, P); g.fill(); g.globalCompositeOperation = 'source-over';
  // warm bounce: the lit paper throws amber up onto the rafters just in front of the brightest bays
  g.save(); poly(g, P); g.clip(); g.globalCompositeOperation = 'screen';
  for (let i = 0; i < POSTS.length - 1; i++) {
    const w = bayGlow(i); if (!w) continue;
    const zb = (POSTS[i] + POSTS[i + 1]) / 2, [x, y] = pr(lerp(HOUSE.eave, HOUSE.wall, 0.8), HOUSE.wallTop + 0.03, zb), kk = kAt(zb), hz = haze(zb), R = kk * 1.15;
    const bg = g.createRadialGradient(x, y, 0, x, y, R); bg.addColorStop(0, `rgba(196,112,48,${0.42 * w * w * (1 - hz)})`); bg.addColorStop(0.5, `rgba(150,80,34,${0.16 * w * w * (1 - hz)})`); bg.addColorStop(1, 'rgba(150,80,34,0)');
    g.fillStyle = bg; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  g.restore();
  return c;
}
function paintDeck() {
  const c = mk(PW, H), g = c.getContext('2d')!, z0 = HOUSE.z0, z1 = HOUSE.z1, Y = HOUSE.deckY;
  // under the veranda: deep shade, foundation stones under each post
  g.fillStyle = '#1c1915'; poly(g, wallQ(HOUSE.deck + 0.05, 0, Y - 0.1, z0, z1)); g.fill();
  for (const z of POSTS) {
    const hz = haze(z) * 0.85, F = wallQ(HOUSE.post - 0.04, 0, 0.2, z - 0.18, z + 0.18);
    g.fillStyle = mixC('#2a2b27', SKYH, hz); poly(g, F); g.fill();
    g.strokeStyle = mixC('#4a4d48', SKYH, hz); g.lineWidth = Math.max(0.8, kAt(z) * 0.01); g.beginPath(); g.moveTo(F[3][0], F[3][1]); g.lineTo(F[2][0], F[2][1]); g.stroke();
  }
  // deck boards (lengthwise), polished, dry under the eave, warm sheen of the shoji glow on them
  const T = flatQ(Y, HOUSE.deck, HOUSE.wall, z0, z1);
  const dg = g.createLinearGradient(T[0][0], T[0][1], T[3][0], T[3][1]); dg.addColorStop(0, '#6b5644'); dg.addColorStop(1, mixC('#7a6450', SKYH, 0.4));
  g.fillStyle = dg; poly(g, T); g.fill();
  const r = rng(4);
  // each plank its own tone (some redder, some greyer, a few replaced boards lighter), with butt joints
  for (let x = HOUSE.deck; x < HOUSE.wall; x += 0.115) {
    const t0 = r(); g.fillStyle = t0 < 0.3 ? 'rgba(30,20,12,0.22)' : t0 < 0.55 ? 'rgba(120,70,40,0.14)' : t0 < 0.8 ? 'rgba(110,110,100,0.1)' : 'rgba(170,140,100,0.12)';
    poly(g, flatQ(Y, x, Math.min(HOUSE.wall, x + 0.115), z0, z1)); g.fill();
    for (let zj = z0 + r() * 2; zj < z1; zj += 1.6 + r() * 2.2) { const a = pr(x + 0.005, Y, zj), b = pr(x + 0.11, Y, zj); g.strokeStyle = 'rgba(26,18,12,0.3)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  }
  for (let x = HOUSE.deck; x < HOUSE.wall; x += 0.115) {
    const a = pr(x, Y, z0), b = pr(x, Y, z1);
    g.strokeStyle = `rgba(40,28,20,${0.55 + r() * 0.2})`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  // glow pools of the paper doors on the polished boards
  for (let i = 0; i < POSTS.length - 1; i++) {
    const z = (POSTS[i] + POSTS[i + 1]) / 2, [x, y] = pr(lerp(HOUSE.deck, HOUSE.wall, 0.72), Y, z), kk = kAt(z);
    const gl = g.createRadialGradient(x, y, 0, x, y, kk * 0.8); gl.addColorStop(0, `rgba(255,206,140,${0.22 * (1 - haze(z))})`); gl.addColorStop(1, 'rgba(255,206,140,0)');
    g.save(); poly(g, T); g.clip(); g.translate(x, y); g.scale(1, 0.35); g.fillStyle = gl; g.fillRect(-kk, -kk, kk * 2, kk * 2); g.restore();
  }
  // the front edge board
  g.fillStyle = '#3e3126'; poly(g, wallQ(HOUSE.deck, Y - 0.11, Y, z0, z1)); g.fill();
  const e0 = pr(HOUSE.deck, Y, z0), e1 = pr(HOUSE.deck, Y, z1);
  // the outer edge is soaked (rain blows in): a wet dark strip on top, then a glossy line catching the sky
  g.fillStyle = 'rgba(30,22,16,0.35)'; poly(g, flatQ(Y + 0.002, HOUSE.deck, HOUSE.deck + 0.14, z0, z1)); g.fill();
  g.lineCap = 'round'; g.strokeStyle = 'rgba(214,224,226,0.28)'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(e0[0], e0[1]); g.lineTo(e1[0], e1[1]); g.stroke();
  g.strokeStyle = 'rgba(236,242,242,0.75)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(e0[0], e0[1] - 0.5); g.lineTo(e1[0], e1[1] - 0.5); g.stroke();
  const fe0 = pr(HOUSE.deck, Y - 0.11, z0), fe1 = pr(HOUSE.deck, Y - 0.11, z1);
  g.strokeStyle = 'rgba(200,214,216,0.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(fe0[0], fe0[1]); g.lineTo(fe1[0], fe1[1]); g.stroke();
  // the step stone in front of the veranda, with a pair of wooden sandals on it
  const sz = 6.9, S = flatQ(0.3, 1.62, 1.98, sz - 0.42, sz + 0.42);
  g.fillStyle = '#34362f'; poly(g, wallQ(1.62, 0, 0.3, sz - 0.42, sz + 0.42)); g.fill();
  { const [cx0, cy0] = pr(1.8, 0, sz), kq = kAt(sz), sg = g.createRadialGradient(0, 0, 0, 0, 0, 1); sg.addColorStop(0, 'rgba(8,10,8,0.6)'); sg.addColorStop(1, 'rgba(8,10,8,0)'); g.save(); g.translate(cx0, cy0); g.scale(kq * 0.32, kq * 0.06); g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); }
  g.fillStyle = '#44463f'; poly(g, S); g.fill();
  for (const dz of [-0.13, 0.11]) {
    g.fillStyle = '#9a7a56'; poly(g, flatQ(0.335, 1.72, 1.94, sz + dz - 0.05, sz + dz + 0.05)); g.fill();
    g.strokeStyle = '#7a2e2a'; g.lineWidth = 1.4; const a = pr(1.75, 0.34, sz + dz), b = pr(1.86, 0.35, sz + dz); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  // deck: damp splash stains along the outer lip and grain on the boards
  { const rs = rng(5150); for (let i = 0; i < 70; i++) { const zz = z0 + rs() * (z1 - z0), [x, y] = pr(HOUSE.deck + rs() * 0.12, Y, zz), kz = kAt(zz); g.fillStyle = `rgba(22,16,12,${0.25 * (1 - haze(zz))})`; g.beginPath(); g.ellipse(x, y, kz * (0.05 + rs() * 0.12), kz * 0.012, 0, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 160; i++) { const zz = z0 + rs() * (z1 - z0), xx = HOUSE.deck + 0.1 + rs() * (HOUSE.wall - HOUSE.deck - 0.15), a2 = pr(xx, Y, zz), b2 = pr(xx, Y, zz + 0.3 + rs() * 0.8); g.strokeStyle = rs() < 0.5 ? 'rgba(30,20,14,0.2)' : 'rgba(150,120,92,0.12)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]); g.stroke(); }
    const lip0 = pr(HOUSE.deck, Y - 0.11, z0), lip1 = pr(HOUSE.deck, Y - 0.11, z1);
    for (let i = 0; i < 50; i++) { const u = rs(), x = lerp(lip0[0], lip1[0], u), y = lerp(lip0[1], lip1[1], u), kz = kAt(lerp(z0, z1, u)); g.fillStyle = 'rgba(14,10,8,0.3)'; g.fillRect(x, y - kz * 0.1, kz * 0.02, kz * 0.1); } }
  // soft cast shadows: the paper doors light the boards from behind, so every post throws a dark fan toward the garden
  const shade = (pts: V[], a0: V, a1: V, al: number) => { const sg = g.createLinearGradient(a0[0], a0[1], a1[0], a1[1]); sg.addColorStop(0, `rgba(12,8,6,${al})`); sg.addColorStop(1, 'rgba(12,8,6,0)'); g.save(); g.filter = 'blur(2px)'; g.fillStyle = sg; poly(g, pts); g.fill(); g.restore(); };
  for (let i = 0; i < POSTS.length; i++) {
    const z = POSTS[i], hz = haze(z), wl = i > 0 ? bayGlow(i - 1) : 0, wr = i < POSTS.length - 1 ? bayGlow(i) : 0;
    if (wr) shade([pr(HOUSE.post, Y, z - 0.13), pr(HOUSE.post + 0.18, Y, z - 0.13), pr(HOUSE.deck, Y, z - 0.6), pr(HOUSE.deck, Y, z - 0.18)], pr(HOUSE.post + 0.18, Y, z - 0.13), pr(HOUSE.deck, Y, z - 0.6), 0.5 * wr * (1 - hz));
    if (wl) shade([pr(HOUSE.post, Y, z + 0.13), pr(HOUSE.post + 0.18, Y, z + 0.13), pr(HOUSE.deck, Y, z + 0.6), pr(HOUSE.deck, Y, z + 0.18)], pr(HOUSE.post + 0.18, Y, z + 0.13), pr(HOUSE.deck, Y, z + 0.6), 0.4 * wl * (1 - hz));
  }
  shade([pr(2.36, Y, 5.17), pr(2.36, Y, 5.33), pr(2.02, Y, 5.42), pr(2.02, Y, 5.2)], pr(2.4, Y, 5.25), pr(2.02, Y, 5.3), 0.55);
  // rain blown in: dark splash stains on the lip board face, wet leaves stuck to the edge
  { const rs = rng(7171);
    for (let i = 0; i < 90; i++) { const zz = z0 + rs() * (z1 - z0), kz = kAt(zz), [x, y] = pr(HOUSE.deck - 0.005, Y - 0.02 - rs() * 0.09, zz); g.fillStyle = `rgba(16,11,8,${(0.2 + rs() * 0.25) * (1 - haze(zz))})`; g.beginPath(); g.ellipse(x, y, kz * (0.02 + rs() * 0.05), kz * (0.015 + rs() * 0.03), 0, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 9; i++) { const zz = 2.2 + rs() * 12, kz = kAt(zz), [x, y] = pr(HOUSE.deck + 0.02 + rs() * 0.08, Y + 0.003, zz), sz = kz * (0.018 + rs() * 0.012), a = rs() * Math.PI;
      g.save(); g.translate(x, y); g.scale(1, 0.4); g.rotate(a); g.fillStyle = mixC(['#5e4a26', '#6e3c20', '#4b5226'][(rs() * 3) | 0], SKYH, haze(zz) * 0.8); g.beginPath(); g.ellipse(0, 0, sz, sz * 0.4, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(210,222,226,0.35)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(0, 0, sz * 0.85, sz * 0.32, 0, Math.PI * 1.1, Math.PI * 1.7); g.stroke(); g.restore();
    } }
  // a small wooden bucket on the veranda, beside the umbrella
  const [tx, ty] = pr(2.45, Y, 5.25), kk = kAt(5.25), bw = kk * 0.1, bh = kk * 0.17;
  { const sg = g.createRadialGradient(0, 0, 0, 0, 0, 1); sg.addColorStop(0, 'rgba(10,7,5,0.6)'); sg.addColorStop(1, 'rgba(10,7,5,0)'); g.save(); g.translate(tx + bw * 0.15, ty + kk * 0.008); g.scale(bw * 1.6, kk * 0.03); g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); }
  const bucket = () => { g.beginPath(); g.moveTo(tx - bw, ty - bh); g.lineTo(tx + bw, ty - bh); g.lineTo(tx + bw * 0.88, ty); g.quadraticCurveTo(tx, ty + kk * 0.018, tx - bw * 0.88, ty); g.closePath(); };
  const bg2 = g.createLinearGradient(tx - bw, 0, tx + bw, 0); bg2.addColorStop(0, '#3a2a1c'); bg2.addColorStop(0.4, '#5a4430'); bg2.addColorStop(1, '#3b2a1d');
  g.fillStyle = bg2; bucket(); g.fill();
  g.save(); bucket(); g.clip();
  g.strokeStyle = 'rgba(20,12,8,0.5)'; g.lineWidth = 1; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(tx + i * bw * 0.28, ty - bh); g.lineTo(tx + i * bw * 0.25, ty + 2); g.stroke(); }
  g.fillStyle = '#1e1a16'; for (const hy of [0.25, 0.72]) g.fillRect(tx - bw, ty - bh * hy - kk * 0.008, bw * 2, kk * 0.016);
  g.strokeStyle = 'rgba(240,170,96,0.55)'; g.lineWidth = Math.max(1, kk * 0.008); g.beginPath(); g.moveTo(tx + bw * 0.94, ty - bh); g.lineTo(tx + bw * 0.84, ty); g.stroke();
  g.restore();
  g.fillStyle = '#2b2118'; g.beginPath(); g.ellipse(tx, ty - bh, bw, kk * 0.022, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#141616'; g.beginPath(); g.ellipse(tx, ty - bh + kk * 0.004, bw * 0.86, kk * 0.016, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(190,204,210,0.4)'; g.lineWidth = 1; g.beginPath(); g.ellipse(tx, ty - bh, bw, kk * 0.022, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  return c;
}
function paintPosts() {
  const c = mk(PW, H), g = c.getContext('2d')!, r = rng(818);
  for (const z of POSTS) {
    const hz = haze(z) * 0.85, kk = kAt(z), za = z - 0.13, zb = z + 0.13, Q = wallQ(HOUSE.post, 0.2, 2.3, za, zb);
    // the near side face of the square post (we see it because the post stands to our right): darker, its far edge warmed by the bay behind
    const SF: V[] = [pr(HOUSE.post, 0.2, za), pr(HOUSE.post + 0.18, 0.2, za), pr(HOUSE.post + 0.18, 2.3, za), pr(HOUSE.post, 2.3, za)];
    { const sg = g.createLinearGradient(SF[0][0], 0, SF[1][0], 0); sg.addColorStop(0, mixC('#30251c', SKYH, hz)); sg.addColorStop(1, mixC('#3e2e21', SKYH, hz)); g.fillStyle = sg; poly(g, SF); g.fill();
      g.save(); poly(g, SF); g.clip(); for (let i = 0; i < 7; i++) { const xx = HOUSE.post + 0.01 + r() * 0.16, wob = r() * 10; g.strokeStyle = r() < 0.5 ? `rgba(14,10,8,${0.35 * (1 - hz)})` : `rgba(120,96,72,${0.18 * (1 - hz)})`; g.lineWidth = Math.max(0.5, kk * 0.004); g.beginPath();
        for (let y = 0.2; y <= 2.3; y += 0.1) { const q = pr(xx + 0.005 * Math.sin(y * 3 + wob), y, za); if (y === 0.2) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]); } g.stroke(); } g.restore();
      const wl = POSTS.indexOf(z) > 0 ? bayGlow(POSTS.indexOf(z) - 1) : 0; g.strokeStyle = `rgba(214,130,62,${0.45 * wl * (1 - hz)})`; g.lineWidth = Math.max(0.8, kk * 0.008); g.beginPath(); g.moveTo(SF[1][0], SF[1][1]); g.lineTo(SF[2][0], SF[2][1]); g.stroke(); }
    const L = pr(HOUSE.post, 1.2, zb)[0], R = pr(HOUSE.post, 1.2, za)[0];
    // rounded edges: dark at both edges, the face toward the grey sky a little lighter
    const gr = g.createLinearGradient(L, 0, R, 0);
    gr.addColorStop(0, mixC('#241b15', SKYH, hz)); gr.addColorStop(0.18, mixC('#5a4736', SKYH, hz)); gr.addColorStop(0.55, mixC('#45362a', SKYH, hz)); gr.addColorStop(1, mixC('#221a14', SKYH, hz));
    g.fillStyle = gr; poly(g, Q); g.fill();
    g.save(); poly(g, Q); g.clip();
    // painterly grain running along the post
    for (let i = 0; i < 11; i++) { const zz = lerp(za, zb, 0.06 + r() * 0.88), wob = r() * 10; g.strokeStyle = r() < 0.5 ? `rgba(16,11,8,${0.42 * (1 - hz)})` : `rgba(130,104,80,${0.26 * (1 - hz)})`; g.lineWidth = Math.max(0.6, kk * 0.005); g.beginPath();
      for (let y = 0.2; y <= 2.3; y += 0.1) { const p = pr(HOUSE.post, y, zz + 0.006 * Math.sin(y * 4 + wob)); if (y === 0.2) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } g.stroke(); }
    // damp splash stain at the foot, darker toward the ground
    const f0 = pr(HOUSE.post, 0.2, z), f1 = pr(HOUSE.post, 0.95 + r() * 0.3, z), dg = g.createLinearGradient(0, f0[1], 0, f1[1]); dg.addColorStop(0, `rgba(14,10,8,${0.6 * (1 - hz)})`); dg.addColorStop(0.6, `rgba(14,10,8,${0.22 * (1 - hz)})`); dg.addColorStop(1, 'rgba(14,10,8,0)');
    g.fillStyle = dg; g.fillRect(f0[0] - kk, f1[1], kk * 2, f0[1] - f1[1]);
    g.filter = `blur(${Math.max(1, kk * 0.006).toFixed(1)}px)`;
    for (let j = 0; j < 9; j++) { const [sx, sy] = pr(HOUSE.post, 0.2, lerp(za, zb, 0.05 + r() * 0.9)), L = kk * (0.25 + r() * 0.5), ww = kk * (0.012 + r() * 0.02), sg = g.createLinearGradient(0, sy, 0, sy - L); sg.addColorStop(0, `rgba(12,8,6,${0.4 * (1 - hz)})`); sg.addColorStop(1, 'rgba(12,8,6,0)');
      g.fillStyle = sg; g.beginPath(); g.moveTo(sx - ww, sy); g.quadraticCurveTo(sx - ww * 0.6, sy - L * 0.6, sx + (r() - 0.5) * ww, sy - L); g.quadraticCurveTo(sx + ww * 0.6, sy - L * 0.6, sx + ww, sy); g.fill(); }
    g.filter = 'none';
    g.restore();
    // moss in the crack where the post meets its foundation stone

  }
  // an oiled-paper umbrella, closed, leaning on the second post: lit only by the sky and the paper doors
  const z = POSTS[1] + 0.3, kk = kAt(z), foot = pr(HOUSE.post + 0.16, HOUSE.deckY, z + 0.32), head = pr(HOUSE.post + 0.05, 1.42, z - 0.12);
  // contact shadow on the boards and where its head rests on the post
  const sh = (p: V, rx: number, ry: number, a: number) => { const sg = g.createRadialGradient(0, 0, 0, 0, 0, 1); sg.addColorStop(0, `rgba(10,7,5,${a})`); sg.addColorStop(1, 'rgba(10,7,5,0)'); g.save(); g.translate(p[0], p[1]); g.scale(rx, ry); g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); };
  // its cast shadow on the boards, thrown toward the garden by the paper doors
  { const a = foot, b = pr(HOUSE.deck + 0.01, HOUSE.deckY, z + 0.15), sg = g.createLinearGradient(a[0], a[1], b[0], b[1]); sg.addColorStop(0, 'rgba(10,7,5,0.5)'); sg.addColorStop(1, 'rgba(10,7,5,0)');
    g.save(); g.filter = 'blur(2px)'; g.fillStyle = sg; poly(g, [pr(HOUSE.post + 0.2, HOUSE.deckY, z + 0.28), pr(HOUSE.post + 0.2, HOUSE.deckY, z + 0.38), pr(HOUSE.deck, HOUSE.deckY, z + 0.26), pr(HOUSE.deck, HOUSE.deckY, z + 0.04)]); g.fill(); g.restore(); }
  sh(foot, kk * 0.12, kk * 0.03, 0.6); sh([head[0] - kk * 0.03, head[1] + kk * 0.04], kk * 0.05, kk * 0.12, 0.35);
  const dx = head[0] - foot[0], dy = head[1] - foot[1], Ln = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
  g.save(); g.translate(foot[0], foot[1]); g.rotate(ang);
  const wB = kk * 0.05, wT = kk * 0.016;
  g.fillStyle = '#2a1e16'; g.fillRect(-kk * 0.005, -kk * 0.006, Ln * 0.12, kk * 0.012);
  const body = () => { g.beginPath(); g.moveTo(Ln * 0.1, -wT); g.lineTo(Ln * 0.72, -wB); g.quadraticCurveTo(Ln * 0.8, 0, Ln * 0.72, wB); g.lineTo(Ln * 0.1, wT); g.closePath(); };
  const ug = g.createLinearGradient(0, -wB, 0, wB); ug.addColorStop(0, '#5a2620'); ug.addColorStop(0.45, '#46201a'); ug.addColorStop(1, '#2a1310');
  g.fillStyle = ug; body(); g.fill();
  g.save(); body(); g.clip();
  g.strokeStyle = 'rgba(18,6,5,0.6)'; g.lineWidth = 1; for (const f of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(Ln * 0.12, wT * f); g.lineTo(Ln * 0.72, wB * f); g.stroke(); }
  // wet sheen: thin cool streaks of sky along the folds; a warm rim from the paper doors on the side facing the house
  g.strokeStyle = 'rgba(190,206,214,0.35)'; g.lineWidth = Math.max(0.7, kk * 0.004); for (const f of [-0.75, -0.2]) { g.beginPath(); g.moveTo(Ln * 0.16, wT * f); g.lineTo(Ln * 0.7, wB * f); g.stroke(); }
  g.strokeStyle = 'rgba(236,160,90,0.45)'; g.lineWidth = Math.max(1, kk * 0.007); g.beginPath(); g.moveTo(Ln * 0.14, wT * 0.85); g.lineTo(Ln * 0.72, wB * 0.88); g.stroke();
  g.restore();
  g.fillStyle = '#8c7658'; g.fillRect(Ln * 0.72, -wB * 0.35, Ln * 0.06, wB * 0.7);
  g.fillStyle = '#2a1e16'; g.fillRect(Ln * 0.78, -kk * 0.009, Ln * 0.22, kk * 0.018);
  g.restore();
  return c;
}
function paintEave() {
  const c = mk(PW, H), g = c.getContext('2d')!, X = HOUSE.eave, z0 = HOUSE.z0 - 0.4, z1 = HOUSE.z1 + 0.6, r = rng(612), Y = HOUSE.eaveY;
  // fascia board: weathered dark wood with grain and damp streaks
  g.fillStyle = '#2b231d'; poly(g, wallQ(X, Y, Y + 0.16, z0, z1)); g.fill();
  for (let z = z0; z < z1; z += 0.07) {
    const hz = haze(z) * 0.85, kk = kAt(z), yy = Y + 0.02 + r() * 0.12, a = pr(X, yy, z), b = pr(X, yy + (r() - 0.5) * 0.01, z + 0.3 + r() * 0.6);
    g.strokeStyle = r() < 0.5 ? `rgba(78,64,50,${0.4 * (1 - hz)})` : `rgba(14,11,9,${0.45 * (1 - hz)})`; g.lineWidth = Math.max(0.5, kk * 0.004);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  // an uneven drip edge: the foot of the board sags where the water gathers
  { const D: V[] = [pr(X, Y + 0.01, z0)]; for (let z = z0; z <= z1; z += 0.11) D.push(pr(X, Y - 0.004 - 0.016 * Math.pow(hu((z * 10) | 0, 7), 3), z)); D.push(pr(X, Y + 0.01, z1)); g.fillStyle = '#1f1914'; poly(g, D); g.fill(); }
  { const rm = rng(6262); for (let i = 0; i < 160; i++) { const zz = z0 + 0.3 + Math.pow(rm(), 1.3) * (z1 - z0 - 0.3), kz = kAt(zz), [mx, my] = pr(X, Y + 0.17 + rm() * 0.03, zz);
    g.fillStyle = mixC(rm() < 0.5 ? '#2c4024' : '#3e5630', SKYH, haze(zz) * 0.85); g.beginPath(); g.ellipse(mx, my, kz * (0.015 + rm() * 0.03), kz * (0.006 + rm() * 0.008), 0, 0, Math.PI * 2); g.fill(); } }
  const e0 = pr(X, Y + 0.16, z0), e1 = pr(X, Y + 0.16, z1);
  g.strokeStyle = 'rgba(150,166,176,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(e0[0], e0[1]); g.lineTo(e1[0], e1[1]); g.stroke();
  // the tile edge: a deep dark gap under the tiles, concave pan tiles between round cap tiles whose end discs face the garden
  const yT = Y + 0.16, R0 = 0.08, sp = 0.27;
  g.fillStyle = '#101317'; poly(g, wallQ(X + 0.01, yT, yT + 0.17, z0, z1)); g.fill();
  for (let z = z0; z < z1; z += sp) {
    const hz = haze(z) * 0.85, kk = kAt(z), n = 10, L: V[] = [];
    for (let i = 0; i <= n; i++) { const u = i / n; L.push(pr(X - 0.005, yT + 0.03 - 0.028 * Math.sin(Math.PI * u), z + R0 * 0.85 + (sp - R0 * 1.7) * u)); }
    for (let i = n; i >= 0; i--) { const u = i / n; L.push(pr(X - 0.005, yT + 0.07 - 0.028 * Math.sin(Math.PI * u), z + R0 * 0.85 + (sp - R0 * 1.7) * u)); }
    g.fillStyle = mixC('#283036', SKYH, hz); poly(g, L); g.fill();
    g.strokeStyle = `rgba(170,188,198,${0.38 * (1 - hz)})`; g.lineWidth = Math.max(0.5, kk * 0.004); g.beginPath();
    for (let i = n + 1; i < L.length; i++) { if (i === n + 1) g.moveTo(L[i][0], L[i][1]); else g.lineTo(L[i][0], L[i][1]); } g.stroke();
  }
  // cap tiles: each end disc is angled down toward the garden (as real eave caps are), so from below it reads round
  const th = 0.75, ux = -Math.sin(th), uy = Math.cos(th);                 // the disc's "up" direction (leans out at the top)
  for (let z = z0; z < z1; z += sp) {
    const hz = haze(z) * 0.85, kk = kAt(z), yc = yT + 0.07, cX = X - 0.03;
    const disc = (rad: number, out = 0): V[] => { const D: V[] = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; D.push(pr(cX - out * Math.cos(th) + Math.sin(a) * rad * ux, yc - out * Math.sin(th) + Math.sin(a) * rad * uy, z + Math.cos(a) * rad)); } return D; };
    // the thickness of the cap: a dark rim just behind the face
    g.fillStyle = mixC('#15191d', SKYH, hz); poly(g, disc(R0 * 1.02, -0.018)); g.fill();
    const D = disc(R0), [cx, cy] = pr(cX, yc, z);
    const dg = g.createLinearGradient(cx, cy - R0 * kk, cx, cy + R0 * kk); dg.addColorStop(0, mixC('#4a545c', SKYH, hz)); dg.addColorStop(0.6, mixC('#2c3338', SKYH, hz)); dg.addColorStop(1, mixC('#1c2226', SKYH, hz));
    g.fillStyle = dg; poly(g, D); g.fill();
    // a raised ring and a round boss (the family crest is just a soft relief)
    g.strokeStyle = mixC('#12161a', SKYH, hz); g.lineWidth = Math.max(0.5, kk * 0.006); poly(g, disc(R0 * 0.74, 0.004)); g.stroke();
    g.strokeStyle = `rgba(150,166,176,${0.25 * (1 - hz)})`; g.lineWidth = Math.max(0.5, kk * 0.003); g.beginPath(); disc(R0 * 0.7, 0.006).slice(4, 13).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    g.fillStyle = mixC('#262d32', SKYH, hz); poly(g, disc(R0 * 0.26, 0.008)); g.fill();
    // the wet top of the rim catches the grey sky
    g.strokeStyle = `rgba(196,210,218,${0.55 * (1 - hz)})`; g.lineWidth = Math.max(0.6, kk * 0.006); g.beginPath(); D.slice(4, 13).forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    // weathering: moss tucked above the cap, lime streaks below some caps
    if (r() < 0.3) { const p = pr(cX + 0.02, yc + R0 * 0.95, z + (r() - 0.5) * R0); g.fillStyle = mixC(r() < 0.5 ? '#34482c' : '#465c34', SKYH, hz); g.globalAlpha = 0.7; g.beginPath(); g.ellipse(p[0], p[1], R0 * kk * 0.28, R0 * kk * 0.11, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
    if (r() < 0.3) { const a = pr(cX, yc - R0 * 0.9, z + (r() - 0.5) * R0 * 0.6), b = pr(X, Y + 0.02, z); g.strokeStyle = `rgba(150,156,150,${0.18 * (1 - hz)})`; g.lineWidth = Math.max(0.5, kk * 0.006); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  }
  return c;
}

// ---------- props ----------
export function lantern(Z: number) {
  const k = kAt(Z), w = k * 1.25, h = k * 1.95, c = mk(w, h), g = c.getContext('2d')!, cx = w / 2, hz = haze(Z) * 0.9, r = rng(707);
  const st = (col: string) => mixC(col, SKYH, hz), base = h * 0.98, Y = (m: number) => base - m * k, X = (m: number) => cx + m * k;
  const STONE = '#5f635c', LIT = '#c3cbc8', SHD = '#121518';
  const down = (y: number) => Math.max(0, (REST.h - y) / Z);
  const fill = (P: V[], col: string) => { g.fillStyle = st(col); poly(g, P); g.fill(); };
  // a hexagonal block seen from the front: left face toward the grey sky (lighter), front face, right face in shade, top face
  const prism = (y0: number, y1: number, hw: number, hwT = hw, col = STONE) => {
    const ob = hw * k * 0.85 * down(y0), ot = hwT * k * 0.85 * down(y1), d = hwT * k * 1.7 * down(y1);
    const xb = (m: number) => X(m * hw), xt = (m: number) => X(m * hwT), yb = Y(y0), yt = Y(y1);
    fill([[xb(-1), yb], [xb(-0.5), yb + ob], [xt(-0.5), yt + ot], [xt(-1), yt]], mixC(col, LIT, 0.26));
    fill([[xb(-0.5), yb + ob], [xb(0.5), yb + ob], [xt(0.5), yt + ot], [xt(-0.5), yt + ot]], col);
    fill([[xb(0.5), yb + ob], [xb(1), yb], [xt(1), yt], [xt(0.5), yt + ot]], mixC(col, SHD, 0.45));
    if (d > 0.5) fill([[xt(-1), yt], [xt(-0.5), yt + ot], [xt(0.5), yt + ot], [xt(1), yt], [xt(0.5), yt - d + ot], [xt(-0.5), yt - d + ot]], mixC(col, LIT, 0.38));
    g.strokeStyle = `rgba(210,222,226,${0.4 * (1 - hz)})`; g.lineWidth = Math.max(0.7, k * 0.004); g.beginPath(); g.moveTo(xt(-1), yt); g.lineTo(xt(-0.5), yt + ot); g.lineTo(xt(0.5), yt + ot); g.stroke();
  };
  const cyl = (y0: number, y1: number, rad: number, col: string) => {
    const gr = g.createLinearGradient(X(-rad), 0, X(rad), 0); gr.addColorStop(0, st(mixC(col, SHD, 0.2))); gr.addColorStop(0.25, st(mixC(col, LIT, 0.24))); gr.addColorStop(0.6, st(col)); gr.addColorStop(1, st(mixC(col, SHD, 0.55)));
    g.fillStyle = gr; g.fillRect(X(-rad), Y(y1), rad * 2 * k, (y1 - y0) * k);
  };
  const moss = (x0: number, x1: number, y: number, th: number, n: number, sz = 1) => {
    for (let i = 0; i < n; i++) { const x = lerp(X(x0), X(x1), r()), yy = Y(y) - r() * th * k; g.fillStyle = st(mixC(r() < 0.55 ? '#2f4426' : '#445e32', '#6e8a48', r() * r() * 0.6)); g.beginPath(); g.ellipse(x, yy, k * (0.012 + r() * 0.03) * sz, k * (0.008 + r() * 0.014) * sz, (r() - 0.5) * 0.6, 0, Math.PI * 2); g.fill(); }
  };
  { const sg = g.createRadialGradient(0, 0, 0, 0, 0, 1); sg.addColorStop(0, 'rgba(8,10,8,0.6)'); sg.addColorStop(1, 'rgba(8,10,8,0)'); g.save(); g.translate(cx, base); g.scale(0.62 * k, 0.12 * k); g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); }
  prism(0, 0.07, 0.42, 0.4, '#565a53'); prism(0.07, 0.2, 0.34, 0.3);
  moss(-0.45, 0.45, 0.02, 0.03, 60); moss(-0.28, 0.25, 0.2, 0.025, 34);
  cyl(0.2, 0.82, 0.085, STONE); cyl(0.47, 0.52, 0.102, '#585c56');
  moss(-0.08, 0.04, 0.32, 0.12, 16, 0.7);
  prism(0.82, 0.9, 0.2, 0.27); prism(0.9, 0.945, 0.27);
  moss(-0.27, 0.2, 0.945, 0.015, 30, 0.8);
  prism(0.945, 1.24, 0.17);
  g.fillStyle = '#22150c'; g.fillRect(X(-0.06), Y(1.165), 0.12 * k, 0.15 * k);
  g.strokeStyle = st('#343733'); g.lineWidth = Math.max(1, k * 0.012); g.strokeRect(X(-0.06), Y(1.165), 0.12 * k, 0.15 * k);
  g.fillStyle = '#1d130b'; g.beginPath(); g.ellipse(X(-0.128), Y(1.09), 0.022 * k, 0.045 * k, 0, 0, Math.PI * 2); g.fill();
  const ey = 1.26, py = 1.44, tipL: V = [X(-0.5), Y(ey + 0.085)], tipR: V = [X(0.5), Y(ey + 0.085)], FL: V = [X(-0.23), Y(ey + 0.03)], FR: V = [X(0.23), Y(ey + 0.03)];
  const PL: V = [X(-0.05), Y(py)], PR: V = [X(0.05), Y(py)];
  fill([tipL, FL, FR, tipR, [X(0.43), Y(ey - 0.005)], [X(-0.43), Y(ey - 0.005)]], '#22251f');
  const roof = () => { g.beginPath(); g.moveTo(tipL[0], tipL[1]); g.quadraticCurveTo(X(-0.36), Y(ey + 0.03), FL[0], FL[1]); g.lineTo(FR[0], FR[1]); g.quadraticCurveTo(X(0.36), Y(ey + 0.03), tipR[0], tipR[1]); g.lineTo(PR[0], PR[1]); g.lineTo(PL[0], PL[1]); g.closePath(); };
  fill([tipL, FL, PL], mixC(STONE, LIT, 0.3)); fill([FL, FR, PR, PL], STONE); fill([FR, tipR, PR], mixC(STONE, SHD, 0.45));
  g.save(); roof(); g.clip();
  moss(-0.48, 0.42, ey + 0.08, 0.05, 90, 1.2); moss(-0.32, 0.22, ey + 0.13, 0.05, 60, 1.1); moss(-0.16, 0.1, py - 0.03, 0.04, 26);
  g.restore();
  g.strokeStyle = st('#262923'); g.lineWidth = Math.max(1, k * 0.016); g.beginPath(); g.moveTo(tipL[0], tipL[1]); g.quadraticCurveTo(X(-0.36), Y(ey + 0.03), FL[0], FL[1]); g.lineTo(FR[0], FR[1]); g.quadraticCurveTo(X(0.36), Y(ey + 0.03), tipR[0], tipR[1]); g.stroke();
  for (let i = 0; i < 24; i++) { const u = r(), x = lerp(X(-0.42), X(0.38), u), y0 = Y(ey + 0.03 + 0.05 * Math.abs(u - 0.5)); g.strokeStyle = st(r() < 0.5 ? '#2c4024' : '#3c5530'); g.lineWidth = Math.max(0.7, k * 0.006); g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (r() - 0.5) * k * 0.01, y0 + k * (0.015 + r() * 0.04)); g.stroke(); }
  prism(py - 0.005, py + 0.03, 0.07);
  const jg = g.createLinearGradient(X(-0.07), 0, X(0.07), 0); jg.addColorStop(0, st(mixC(STONE, LIT, 0.3))); jg.addColorStop(0.5, st(STONE)); jg.addColorStop(1, st(mixC(STONE, SHD, 0.5)));
  g.fillStyle = jg; g.beginPath(); g.moveTo(X(-0.058), Y(py + 0.035)); g.bezierCurveTo(X(-0.08), Y(py + 0.11), X(-0.012), Y(py + 0.14), X(0), Y(py + 0.18)); g.bezierCurveTo(X(0.012), Y(py + 0.14), X(0.08), Y(py + 0.11), X(0.058), Y(py + 0.035)); g.closePath(); g.fill();
  moss(-0.05, 0.03, py + 0.07, 0.03, 8, 0.6);
  for (let i = 0; i < 22; i++) {
    const top = r() < 0.6 ? ey - 0.005 : 0.82, x = X((r() - 0.5) * (top > 1 ? 0.32 : 0.16)), L = (0.08 + r() * 0.22) * k, sg = g.createLinearGradient(0, Y(top), 0, Y(top) + L);
    sg.addColorStop(0, 'rgba(16,20,16,0.3)'); sg.addColorStop(1, 'rgba(16,20,16,0)'); g.fillStyle = sg; g.fillRect(x, Y(top), Math.max(1, k * (0.006 + r() * 0.01)), L);
  }
  for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(176,186,166,0.2)' : 'rgba(110,120,90,0.2)'; g.beginPath(); g.arc(X((r() - 0.5) * 0.5), Y(0.05 + r() * 1.3), k * (0.004 + r() * 0.008), 0, Math.PI * 2); g.fill(); }
  return {c, ox: cx, oy: base};
}
// a hydrangea clump: big glossy leaves and mophead flower balls made of small four-petal florets
const HYD: string[][] = [['#36466e', '#4a5a80', '#5f7094'], ['#463f6c', '#584f7c', '#6c628c'], ['#3c4c76', '#4e4c7a', '#705c7e']];
export function hydrangea(Z: number, wM: number, hM: number, seed: number, pal = 0, haz = true) {
  const k = kAt(Z), w = wM * k * 1.25, h = hM * k * 1.25, c = mk(w, h), g = c.getContext('2d')!, r = rng(seed), hz = haz ? haze(Z) * 0.9 : 0;
  const L = (col: string) => mixC(col, SKYH, hz);
  const leaf = (x: number, y: number, s: number, a: number, dark: number) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = L(mixC('#1d3826', '#3f6a40', dark)); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.5, -s * 0.35, s * 0.9, -s * 0.15, s, 0); g.bezierCurveTo(s * 0.9, s * 0.18, s * 0.5, s * 0.36, 0, 0); g.fill();
    g.strokeStyle = L('#1f3c28'); g.lineWidth = Math.max(0.5, s * 0.025); g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.92, 0); g.stroke();
    g.strokeStyle = `rgba(210,228,222,${0.22 * dark * (1 - hz)})`; g.lineWidth = Math.max(0.5, s * 0.02); g.beginPath(); g.moveTo(s * 0.2, -s * 0.16); g.quadraticCurveTo(s * 0.55, -s * 0.26, s * 0.85, -s * 0.08); g.stroke();
    g.restore();
  };
  const base = h * 0.98, mcx = w / 2, mcy = base - h * 0.34, mrx = w * 0.42, mry = h * 0.36;
  // the shaded body of the bush: no gaps to see through
  g.save(); g.beginPath(); g.rect(0, 0, w, base); g.clip();
  const bg = g.createRadialGradient(mcx, mcy, 0, mcx, mcy + mry * 0.3, mrx);
  bg.addColorStop(0, L('#1a2e21')); bg.addColorStop(0.75, L('#16281d')); bg.addColorStop(1, 'rgba(22,40,29,0)');
  g.fillStyle = bg; g.beginPath(); g.ellipse(mcx, mcy + mry * 0.35, mrx * 0.95, mry * 0.95, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  const N = Math.round(110 * wM);
  for (let i = 0; i < N; i++) {                                         // back to front: dark inner leaves, lit outer ones
    const f = i / N, a = r() * Math.PI * 2, rr = Math.sqrt(r()) * (0.55 + 0.45 * f);
    const x = mcx + Math.cos(a) * mrx * rr, y = mcy + Math.sin(a) * mry * rr * 0.9 + mry * 0.15, s = k * (0.11 + r() * 0.07);
    const out = Math.atan2(y - mcy - mry * 0.4, x - mcx) + (r() - 0.5) * 0.9;
    leaf(x, y, s, out, 0.15 + 0.55 * f * clamp(1 - (y - mcy) / mry * 0.6));
  }
  const heads = Math.max(2, Math.round(wM * 4.5)), P = HYD[pal % HYD.length];
  for (let j = 0; j < heads; j++) {
    // heads follow the dome: highest in the middle, lower and further forward toward the sides, never in a row
    const hx2 = w * (0.18 + 0.64 * (j + 0.2 + r() * 0.6) / heads), ux = (hx2 - mcx) / mrx, dome = Math.sqrt(Math.max(0, 1 - ux * ux));
    const hy = mcy - mry * (0.05 + 0.7 * dome) + mry * (r() - 0.5) * 0.35 + (j % 2) * mry * 0.22, hr = k * (0.09 + r() * 0.06);
    g.fillStyle = L('#2a3f5a'); g.beginPath(); g.arc(hx2, hy, hr * 0.95, 0, Math.PI * 2); g.fill();
    for (let n = 0; n < 140; n++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * hr, fx = hx2 + Math.cos(a) * rr, fy = hy + Math.sin(a) * rr * 0.9;
      const lit = clamp(0.55 - (fy - hy) / hr * 0.6 - (fx - hx2) / hr * 0.15 + (r() - 0.5) * 0.4);
      const col = lit > 0.66 ? P[2] : lit > 0.33 ? P[1] : P[0], fs = hr * (0.13 + r() * 0.05);
      g.fillStyle = L(col); g.save(); g.translate(fx, fy); g.rotate(r() * 1.6);
      for (let q = 0; q < 4; q++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(fs * 0.55, 0, fs * 0.55, fs * 0.4, 0, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
    // wet sheen on the top of the ball
    g.strokeStyle = `rgba(200,212,226,${0.22 * (1 - hz)})`; g.lineWidth = Math.max(0.6, hr * 0.05); g.beginPath(); g.arc(hx2, hy, hr * 0.82, Math.PI * 1.15, Math.PI * 1.7); g.stroke();
    for (let q = 0; q < 3; q++) leaf(hx2 + (r() - 0.5) * hr * 1.4, hy + hr * (0.75 + r() * 0.3), k * (0.1 + r() * 0.05), (r() < 0.5 ? Math.PI + 0.5 : -0.5) + (r() - 0.5) * 0.6, 0.55 + r() * 0.3);
  }
  return {c, ox: w / 2, oy: base};
}
function fence(Z: number) {
  // a low bamboo fence along the back of the garden with a small roofed gate
  const c = mk(PW, H), g = c.getContext('2d')!, k = kAt(Z), base = groundY(Z), hz = haze(Z);
  const col = (s: string) => mixC(s, SKYH, hz * 0.9);
  const xs = pr(-22, 0, Z)[0], xe = pr(0.9, 0, Z)[0], gx = pr(-2.55, 0, Z)[0];
  for (let x = xs; x < xe; x += 0.075 * k) {
    if (Math.abs(x - gx) < 0.7 * k) continue;
    g.fillStyle = col(hu(x | 0, 3) < 0.5 ? '#4e5640' : '#5b6148'); g.fillRect(x, base - 1.15 * k, 0.06 * k, 1.15 * k);
    g.fillStyle = col('#7d866a'); g.fillRect(x + 0.01 * k, base - 1.15 * k, 0.012 * k, 1.15 * k);
  }
  g.fillStyle = col('#4b4f3a'); g.fillRect(xs, base - 0.95 * k, xe - xs, 0.04 * k); g.fillRect(xs, base - 0.4 * k, xe - xs, 0.04 * k);
  // the gate: thick weathered posts, a through crossbar, a slatted door on battens with iron hinges, a deep gabled roof
  const rg = rng(2323);
  const wood = (x: number, y: number, w: number, h: number, base: string, vert = true) => { g.fillStyle = col(base); g.fillRect(x, y, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = rg() < 0.5 ? 'rgba(14,10,8,0.3)' : 'rgba(150,132,108,0.14)'; if (vert) g.fillRect(x + rg() * w, y, Math.max(0.6, w * 0.05), h); else g.fillRect(x, y + rg() * h, w, Math.max(0.6, h * 0.08)); } };
  const pw = 0.18 * k, gh = 2.0 * k, top = base - gh, dh = 1.32 * k, d0 = gx - 0.48 * k, dw = 0.96 * k;
  for (let i = 0; i < 7; i++) wood(d0 + i * dw / 7, base - dh, dw / 7 - Math.max(0.7, 0.012 * k), dh, i % 2 ? '#56432f' : '#5f4a36');   // door slats, thin gaps
  for (let i = 0; i < 9; i++) wood(d0 + i * dw / 9, top - 0.02 * k, dw / 9 - Math.max(0.7, 0.012 * k), base - dh - top + 0.04 * k, i % 2 ? '#4a3a2a' : '#524030');   // upper slats (ranma) up to the beam
  for (const by of [0.8, 0.22]) wood(d0, base - dh * by - 0.035 * k, dw, 0.07 * k, '#3c2f23', false);                         // battens
  for (const by of [0.8, 0.22]) { const y = base - dh * by; g.fillStyle = col('#151617'); g.fillRect(d0 - 0.03 * k, y - 0.03 * k, 0.36 * k, 0.06 * k);   // iron strap hinges and nail heads
    g.fillStyle = col('#141516'); g.fillRect(d0 - 0.05 * k, y - 0.035 * k, 0.05 * k, 0.07 * k); g.fillStyle = col('#4a4e52'); for (let n = 0; n < 3; n++) g.fillRect(d0 + (0.06 + n * 0.08) * k, y - 0.006 * k, Math.max(1, 0.012 * k), Math.max(1, 0.012 * k)); }
  g.fillStyle = col('#2a2018'); g.fillRect(d0 + dw * 0.86, base - dh * 0.55, 0.05 * k, 0.1 * k);                                     // a wooden latch
  for (const px of [gx - 0.66 * k, gx + 0.66 * k - pw]) { wood(px, top, pw, gh, '#3b2e24'); g.fillStyle = col('#251c16'); g.fillRect(px + pw * 0.7, top, pw * 0.3, gh); }   // posts, shaded side
  wood(gx - 0.84 * k, base - 1.6 * k, 1.68 * k, 0.085 * k, '#352a20', false);                                                      // nuki through the posts
  wood(gx - 0.9 * k, top - 0.1 * k, 1.8 * k, 0.11 * k, '#2f251d', false);                                                          // top beam
  // the roof: a deep overhang, dark underside, tiled gable, barge boards with small round caps
  const ry = top - 0.1 * k, ov = 1.2 * k, rh = 0.52 * k;
  g.fillStyle = col('#1a1716'); g.beginPath(); g.moveTo(gx - ov, ry + 0.02 * k); g.lineTo(gx + ov, ry + 0.02 * k); g.lineTo(gx + ov * 0.9, ry - 0.08 * k); g.lineTo(gx - ov * 0.9, ry - 0.08 * k); g.closePath(); g.fill();
  const roof = () => { g.beginPath(); g.moveTo(gx - ov - 0.05 * k, ry - 0.04 * k); g.lineTo(gx, ry - rh); g.lineTo(gx + ov + 0.05 * k, ry - 0.04 * k); g.lineTo(gx + ov, ry + 0.01 * k); g.lineTo(gx, ry - rh + 0.08 * k); g.lineTo(gx - ov, ry + 0.01 * k); g.closePath(); };
  { const rgd = g.createLinearGradient(0, ry - rh, 0, ry); rgd.addColorStop(0, col('#4a535a')); rgd.addColorStop(1, col('#30373c')); g.fillStyle = rgd; roof(); g.fill(); }
  g.fillStyle = col('#2b2622'); g.beginPath(); g.moveTo(gx - ov * 0.86, ry - 0.06 * k); g.lineTo(gx, ry - rh + 0.09 * k); g.lineTo(gx + ov * 0.86, ry - 0.06 * k); g.closePath(); g.fill();   // gable face in shadow
  g.strokeStyle = col('#20242a'); g.lineWidth = Math.max(0.7, 0.012 * k); for (let i = 1; i < 6; i++) { const f = i / 6; g.beginPath(); g.moveTo(gx - (ov + 0.05 * k) * f, ry - 0.04 * k - (rh - 0.04 * k) * (1 - f)); g.lineTo(gx - (ov + 0.05 * k) * f + 0.03 * k, ry - 0.04 * k - (rh - 0.04 * k) * (1 - f) + 0.05 * k); g.moveTo(gx + (ov + 0.05 * k) * f, ry - 0.04 * k - (rh - 0.04 * k) * (1 - f)); g.lineTo(gx + (ov + 0.05 * k) * f - 0.03 * k, ry - 0.04 * k - (rh - 0.04 * k) * (1 - f) + 0.05 * k); g.stroke(); }
  g.fillStyle = col('#3c4248'); g.fillRect(gx - 0.08 * k, ry - rh - 0.05 * k, 0.16 * k, 0.08 * k);                                 // ridge end
  for (const s of [-1, 1]) { g.fillStyle = col('#454c52'); g.beginPath(); g.arc(gx + s * (ov + 0.03 * k), ry - 0.02 * k, 0.04 * k, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = `rgba(200,212,220,${0.3 * (1 - hz)})`; g.lineWidth = 1; g.beginPath(); g.moveTo(gx - ov, ry - 0.05 * k); g.lineTo(gx, ry - rh - 0.01 * k); g.stroke();   // wet sky sheen on the upper slope
  // the deep roof shades the top of the door and the posts
  { const sg = g.createLinearGradient(0, ry, 0, base - dh + 0.5 * k); sg.addColorStop(0, 'rgba(8,8,10,0.85)'); sg.addColorStop(0.5, 'rgba(8,8,10,0.6)'); sg.addColorStop(1, 'rgba(8,8,10,0)');
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = sg; g.fillRect(gx - 0.95 * k, ry + 0.02 * k, 1.9 * k, base - dh + 0.5 * k - ry); g.restore(); }
  // damp: a dark wet line along the foot, streaks running down from the rails, moss on the gate roof and the post feet
  const rw = rng(1919);
  g.globalCompositeOperation = 'source-atop';
  const dl = g.createLinearGradient(0, base, 0, base - 0.4 * k); dl.addColorStop(0, 'rgba(16,18,12,0.5)'); dl.addColorStop(1, 'rgba(16,18,12,0)'); g.fillStyle = dl; g.fillRect(xs, base - 0.4 * k, xe - xs, 0.4 * k);
  for (let i = 0; i < 90; i++) { const x = lerp(xs, xe, rw()), y0 = base - (rw() < 0.5 ? 0.95 : 0.4) * k, L = (0.1 + rw() * 0.3) * k, sg = g.createLinearGradient(0, y0, 0, y0 + L); sg.addColorStop(0, 'rgba(18,20,14,0.3)'); sg.addColorStop(1, 'rgba(18,20,14,0)'); g.fillStyle = sg; g.fillRect(x, y0, Math.max(1, 0.012 * k), L); }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 46; i++) { const u = rw(), s = rw() < 0.5 ? -1 : 1, x = gx + s * u * (1.2 * k), y = top - 0.1 * k - 0.52 * k * (1 - u) - rw() * 0.03 * k; g.fillStyle = col(rw() < 0.5 ? '#33482a' : '#46603a'); g.beginPath(); g.ellipse(x, y, (0.03 + rw() * 0.04) * k, (0.012 + rw() * 0.012) * k, 0, 0, Math.PI * 2); g.fill(); }
  for (const px of [gx - 0.66 * k + 0.09 * k, gx + 0.66 * k - 0.09 * k]) for (let i = 0; i < 16; i++) { g.fillStyle = col(rw() < 0.5 ? '#2e4426' : '#46603a'); g.beginPath(); g.ellipse(px + (rw() - 0.5) * 0.36 * k, base - rw() * 0.2 * k, (0.03 + rw() * 0.04) * k, (0.015 + rw() * 0.02) * k, 0, 0, Math.PI * 2); g.fill(); }
  // the foot of the gate dissolves into the low cool mist
  { const mg = g.createLinearGradient(0, base, 0, base - 0.5 * k); mg.addColorStop(0, 'rgba(150,166,184,0.45)'); mg.addColorStop(1, 'rgba(150,166,184,0)'); g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = mg; g.fillRect(gx - 1.3 * k, base - 0.5 * k, 2.6 * k, 0.5 * k); g.restore(); }
  return c;
}
function treeline(Z: number) {
  const c = mk(PW, H), g = c.getContext('2d')!, k = kAt(Z), r = rng(808), flats = new Map<string, HTMLCanvasElement>(), ids = ['oak', 'teal', 'fir', 'pine', 'teal', 'spread', 'fir'];
  const xmax = (REST.cx + 1.2 * k) + M;
  // two rows: a taller back row, a lower front row, overlapping so no sky shows between the crowns
  for (const row of [0, 1]) for (let x = -60; x < xmax; x += (row ? 0.75 : 1.0) * k + r() * 1.1 * k) {
    const id = ids[(r() * ids.length) | 0], key = id + (1 + ((r() * 2) | 0)), zz = Z + (row ? 0.5 : 4) + r() * 2.5, kk = kAt(zz);
    if (!flats.has(key)) flats.set(key, buildTree(+key.slice(-1), SPECIES[id]));
    const hm = (row ? 6 : 9) + r() * 4, m = hm * kk / 818, base = groundY(zz) + (row ? 0 : 0);
    g.drawImage(flats.get(key)!, x - 337 * m, base - 1066 * m, 720 * m, 1280 * m);
  }
  // a dark wet hedge of shrubs along the foot of the trees
  const sh = buildTree(1, SPECIES.shrub), sh2 = buildTree(2, SPECIES.shrub);
  for (let x = -60; x < xmax; x += 0.55 * k + r() * 0.5 * k) {
    const hm = 2.4 + r() * 1.4, m = hm * kAt(Z + 0.2) / 300, b = groundY(Z + 0.2);
    g.drawImage(r() < 0.5 ? sh : sh2, x - 337 * m, b - 1066 * m, 720 * m, 1280 * m);
  }
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(20,40,40,0.25)'; g.fillRect(0, 0, PW, H);                       // wet, darker foliage
  g.fillStyle = SKYH; g.globalAlpha = haze(Z + 3) * 1.05; g.fillRect(0, 0, PW, H);
  flats.clear();
  return c;
}

// ground cover: a fern / hosta clump (strap leaves fanning out from one root) and a mossy garden boulder
function fernClump(Z: number, sizeM: number, seed: number) {
  const k = kAt(Z), w = sizeM * k * 2.2, h = sizeM * k * 1.3, c = mk(w, h), g = c.getContext('2d')!, r = rng(seed), hz = haze(Z) * 0.9;
  const cx = w / 2, by = h * 0.96, n = 26 + ((r() * 14) | 0);
  for (let i = 0; i < n; i++) {
    const f = i / n, a = -Math.PI / 2 + (r() - 0.5) * 2.6 * (0.5 + 0.5 * (1 - f)), L = sizeM * k * (0.55 + r() * 0.5), droop = 0.35 + r() * 0.4;
    const ex = cx + Math.cos(a) * L, ey = by + Math.sin(a) * L * 0.75 + L * droop * 0.5, mx = cx + Math.cos(a) * L * 0.55, my = by + Math.sin(a) * L * 0.75 - L * 0.1;
    const col = mixC(mixC('#15281b', '#3a6236', 0.2 + 0.55 * f * r()), SKYH, hz), wd = L * (0.06 + r() * 0.05);
    g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = wd; g.beginPath(); g.moveTo(cx, by); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
    g.strokeStyle = `rgba(215,232,222,${0.13 * f * (1 - hz)})`; g.lineWidth = Math.max(0.5, wd * 0.15); g.beginPath(); g.moveTo(cx + (mx - cx) * 0.3, by + (my - by) * 0.3); g.quadraticCurveTo(mx, my - wd * 0.3, ex, ey); g.stroke();
  }
  return {c, ox: cx, oy: by};
}
function boulder(Z: number, wM: number, hM: number, seed: number) {
  const k = kAt(Z), w = wM * k * 1.3, h = hM * k * 1.2, c = mk(w, h), g = c.getContext('2d')!, r = rng(seed), hz = haze(Z) * 0.9;
  const cx = w / 2, by = h * 0.97, rx = wM * k * 0.5, ry = hM * k;
  // a lumpy outline that bulges and tucks back in at the ground (no vertical box sides)
  // a mound profile: round on top, sloping (not vertical) flanks into the ground, lumpy
  const prof = (u: number) => ry * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.3)), 0.8) * (1 + 0.06 * Math.sin(u * 4 + seed) + 0.03 * Math.sin(u * 9 + seed * 2) + 0.015 * Math.sin(u * 23 + seed) - 0.03 * Math.pow(Math.abs(Math.sin(u * 6 + seed * 3)), 8));
  const shape = () => { g.beginPath(); g.moveTo(cx - rx, by); for (let i = 0; i <= 60; i++) { const u = -1 + 2 * i / 60; g.lineTo(cx + u * rx, by - prof(u)); } g.lineTo(cx + rx, by); g.closePath(); };
  const sg2 = g.createRadialGradient(cx, 0, 0, cx, 0, rx * 1.1); sg2.addColorStop(0, 'rgba(10,14,12,0.55)'); sg2.addColorStop(1, 'rgba(10,14,12,0)');
  g.save(); g.translate(0, by); g.scale(1, 0.22); g.fillStyle = sg2; g.fillRect(cx - rx * 1.2, -rx * 1.2, rx * 2.4, rx * 2.4); g.restore();
  const bg = g.createLinearGradient(0, by - ry, 0, by); bg.addColorStop(0, mixC('#6d726c', SKYH, hz)); bg.addColorStop(1, mixC('#2c2f2b', SKYH, hz));
  g.fillStyle = bg; shape(); g.fill();
  g.save(); shape(); g.clip();
  for (let i = 0; i < 18; i++) { g.fillStyle = mixC(r() < 0.6 ? '#3f5f34' : '#557a40', SKYH, hz); g.beginPath(); g.ellipse(cx + (r() - 0.5) * rx * 1.6, by - ry * (0.7 + r() * 0.4), rx * (0.15 + r() * 0.3), ry * (0.08 + r() * 0.1), 0, 0, Math.PI * 2); g.fill(); }
  g.restore();
  g.strokeStyle = `rgba(220,230,230,${0.4 * (1 - hz)})`; g.lineWidth = Math.max(0.8, k * 0.007); g.beginPath();
  for (let i = 0; i <= 20; i++) { const u = -0.75 + i / 20 * 0.7; g.lineTo(cx + u * rx + 2, by - prof(u) + 2.5); }
  g.stroke();
  for (let i = 0; i < 36; i++) { const u = (r() - 0.5) * 2.1; g.fillStyle = mixC(r() < 0.5 ? '#2c4226' : '#3e5a30', SKYH, hz); g.beginPath(); g.ellipse(cx + u * rx, by - r() * ry * 0.12, rx * (0.05 + r() * 0.08), ry * (0.04 + r() * 0.05), 0, 0, Math.PI * 2); g.fill(); }
  return {c, ox: cx, oy: by};
}

export function paintCozy(): Cozy {
  const sky = paintSky();
  const far: Sprite[] = [
    {c: paintRidge(260, 34, 3, '#90a19e', 40), x: 0, y: 0, Z: 260},
    {c: paintRidge(110, 16, 7, '#738885', 30), x: 0, y: 0, Z: 110},
    {c: paintRidge(60, 9, 13, '#5f7672', 24), x: 0, y: 0, Z: 60},
  ];
  const {c: ground, m: reflMask} = paintGround();
  const sprites: Sprite[] = [];
  sprites.push({c: treeline(26), x: 0, y: 0, Z: 26, refl: true, key: 27});
  sprites.push({c: fence(19), x: 0, y: 0, Z: 19, refl: true});
  // the stone lantern (the hydrangeas were replaced by tall wet grass and wildflowers, see compositeCozy GRASS)
  const put = (o: {c: HTMLCanvasElement; ox: number; oy: number}, X: number, Z: number, refl = true, bobM = 0) => { const [x, y] = pr(X, 0, Z); sprites.push({c: o.c, x: x - o.ox, y: y - o.oy, Z, refl, ...(bobM ? {bob: bobPoints(o.c, 24, (X * 100 + Z * 10) | 0), bobR: Math.max(5, bobM * kAt(Z))} : {})}); };
  put(lantern(LANTERN.Z), LANTERN.X, LANTERN.Z);
  // ground cover in the open garden: ferns and low leafy clumps, two mossy boulders
  const r9 = rng(9090);
  for (let i = 0; i < 12; i++) {
    const Z = 2.8 + Math.pow(r9(), 1.3) * 11, X = -1.4 - r9() * (2.2 + Z * 0.55);
    if (Math.hypot(X - LANTERN.X, Z - LANTERN.Z) < 0.8 || landKind(X, Z) !== 1 || STONES.some((st) => Math.hypot(st[0] - X, (st[1] - Z) * 0.8) < 0.55)) continue;
    put(fernClump(Z, 0.3 + r9() * 0.25, 100 + i), X, Z, true, 0.06);
  }
  for (const b of BOULDERS) put(boulder(b[1], b[2], b[3], b[4]), b[0], b[1]);
  // garden trees (animated, the tree engine), wet: darker, cooler, hazed by distance
  const trees: Cozy['trees'] = [];
  const addTree = (id: string, seed: number, X: number, Z: number, hm: number) => {
    const L: Look = {filter: 'brightness(0.8) saturate(0.82) hue-rotate(-8deg)', hz: haze(Z) * 0.95, hzCol: SKYH, blur: Z > 14 ? 0.35 : 0};
    const [x, y] = pr(X, 0, Z), sc = hm * kAt(Z) / 620;
    const T = plant(id, seed, x - M, y, sc, 1, L);
    // a flat copy for the reflections in the puddles (cheap, painted once)
    const f = buildTree(seed, SPECIES[id]), m = sc * 620 / 818, fc = mk(720 * m, 1280 * m), fg2 = fc.getContext('2d')!;
    fg2.filter = L.filter; fg2.drawImage(f, 0, 0, fc.width, fc.height); fg2.filter = 'none';
    fg2.globalCompositeOperation = 'source-atop'; fg2.fillStyle = SKYH; fg2.globalAlpha = L.hz; fg2.fillRect(0, 0, fc.width, fc.height);
    trees.push({T, Z, flat: {c: fc, x: x - 337 * m, y: y - 1066 * m, Z}});
  };
  for (const [X, Z, hm, sd] of [[-8.6, 14.2, 1.5, 1], [-7.2, 14.6, 1.1, 2], [-4.8, 16.6, 1.3, 3], [-12, 17.2, 1.6, 1], [-14.5, 20, 1.8, 2], [-3.4, 16.9, 0.9, 2]] as number[][]) {
    const sb = buildTree(sd, SPECIES.shrub), [x, y] = pr(X, 0, Z), m = hm * kAt(Z) / 300, c2 = mk(720 * m, 1280 * m), k2 = c2.getContext('2d')!;
    k2.filter = 'brightness(0.72) saturate(0.85)'; k2.drawImage(sb, 0, 0, c2.width, c2.height); k2.filter = 'none';
    k2.globalCompositeOperation = 'source-atop'; k2.fillStyle = SKYH; k2.globalAlpha = haze(Z) * 0.95; k2.fillRect(0, 0, c2.width, c2.height);
    sprites.push({c: c2, x: x - 337 * m, y: y - 1066 * m, Z: Z - 0.3, refl: true});
  }
  addTree('oak', 2, -8.2, 15, 7.5); addTree('teal', 1, -12.5, 18, 8.5); addTree('oak', 5, -4.2, 17.5, 7.2); addTree('fir', 2, -15, 21, 9);
  // a denser, rain-soaked forest behind the fence, at varied sizes and depths (the mist thickens with distance)
  addTree('teal', 2, -6.6, 23, 9.5); addTree('linden', 1, -18, 25, 9); addTree('fir', 1, -9.8, 28, 11); addTree('oak', 3, -1.6, 26, 8.5); addTree('spread', 1, -13.5, 32, 10); addTree('pine', 1, -4.4, 34, 12);
  clearBases();
  const fg: Sprite[] = [];
  // soften the vector-sharp house edges by ~0.6 px (like a lens, not a blur)
  const soft = (c0: HTMLCanvasElement) => { const o = mk(c0.width, c0.height), og = o.getContext('2d')!; og.filter = 'blur(0.6px)'; og.drawImage(c0, 0, 0); return o; };
  return {sky, far, ground, reflMask, wall: soft(paintWall()), soffit: soft(paintSoffit()), deck: soft(paintDeck()), posts: soft(paintPosts()), eave: soft(paintEave()), sprites, trees, fg};
}
