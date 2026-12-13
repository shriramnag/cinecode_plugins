// Forest parallax scene v2: the anime tree engine planted in depth, ALIVE.
// - Trees: 8 grown variants (own crown shapes) x 5 colour tints; each tree has a static lean and sways in the wind
//   (drawn in horizontal strips, offset more toward the crown, so it BENDS rather than tilts).
// - Grass: thousands of blades drawn every frame (thin blades, wide blades, seed stalks, flowers), each bending in a
//   travelling wind field with gusts; parallax per blade by its depth on the ground.
// - Sky: sun with glow, cel-shaded cumulus (lit lobes, crescent shadows) drifting.
// - Light: sun shafts (screen), warm light pool in the clearing, bloom, warm grade, vignette.
// - Flying leaves carried by the wind, fluttering (flip + spin), at two depths.
// Static parts (sky, far tree wall, grounds) are painted once; frames are pure functions of (p, t).
import {buildTree, buildTreePieces} from '../tree/paintTree2';
import {SPECIES} from '../tree/species';
import {hills, drawPath, onPath, drawFence, drawPoles, treeShadowTex, cloudShadowTex, drawCloudShadows} from './meadowSet';

export const W = 1280, H = 720;
export const PAN = 200;
type C2 = CanvasRenderingContext2D;
type RGB = [number, number, number];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hx = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lerpC = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export const SUN = {x: 470, y: 78};
const HAZE = '#d3e8e2';

// ---------- moods ----------
// meadow: bright forest edge, open sky. deep: inside the forest, a canopy overhead, glowing green-gold fog in the
// distance, dark near trees, sun breaking through one gap in shafts with dust drifting in them.
export type Mood = 'meadow' | 'deep';
type Pal = {deep: boolean; haze: string; g: [string, string, string]; blobD: string; blobL: string; sp: [string, string];
  bush: [string, string, string]; dark: string[]; tip: string[]; tree: [string, string, string]; hz: [number, number]};
const PALS: Record<Mood, Pal> = {
  meadow: {deep: false, haze: HAZE, g: ['#86c25a', '#62a345', '#3b7a36'], blobD: 'rgba(36,80,58,0.3)', blobL: 'rgba(200,235,130,0.25)',
    sp: ['#b2df84', '#3a7234'], bush: ['#2c5446', '#26493f', '#74a64f'],
    dark: ['#2c6a2e', '#357634', '#2a5f33', '#3f7e35'], tip: ['#b2da74', '#cde58a', '#dcdc7a', '#a3d06a', '#e8da8a'],
    tree: ['none', 'brightness(0.9)', 'brightness(0.78) saturate(1.1)'], hz: [0.26, 0.05]},
  deep: {deep: true, haze: '#b9cf8f', g: ['#46742f', '#284f25', '#132a19'], blobD: 'rgba(8,26,18,0.42)', blobL: 'rgba(200,225,110,0.18)',
    sp: ['#86b35a', '#1d3a21'], bush: ['#1b3a2c', '#173126', '#557f3a'],
    dark: ['#163a1f', '#1d4826', '#15331d', '#24522a'], tip: ['#3c742c', '#538c36', '#336628', '#4a8232', '#6f9f44'],
    tree: ['brightness(0.82) saturate(0.95)', 'brightness(0.58) saturate(1.05)', 'brightness(0.4) saturate(1.15)'], hz: [0.34, 0.08]},
};
let PAL: Pal = PALS.meadow;

// ---------- wind: an irregular gust envelope ----------
// Calm baseline plus sudden surges: each gust rises fast (fractions of a second), then dies away slowly, and travels
// across the scene left to right. Everything (grass, clusters, trunks, flying leaves) is driven by this one field.
const GUSTS: [number, number, number, number][] = (() => {       // [start, strength, attack, decay]
  const r = rng(4711), out: [number, number, number, number][] = [];
  for (let t = -4; t < 24;) { t += 1.3 + r() * 2.7; out.push([t, 0.5 + r() * 0.8, 0.25 + r() * 0.35, 0.8 + r() * 1.3]); }
  return out;
})();
function noise1(x: number) {                                       // smooth 1D value noise, -1..1
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const h = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return h(i) * (1 - u) + h(i + 1) * u;
}
function gustAt(x: number, t: number, lag: number) {
  let g = 0;
  const tt = t - x / 420;                                          // the gust front crosses the frame in ~3 s
  for (const [t0, a, att, dec] of GUSTS) {
    const u = tt - t0; if (u < 0 || u > (dec + lag) * 6 + att) continue;
    const at = att + lag * 0.8, dc = dec + lag;
    g += a * (u < at ? (u / at) * (u / at) * (3 - 2 * u / at) : Math.exp(-(u - at) / dc));
  }
  return g;
}
// G: wind strength at x (0.2 calm .. ~1.6 in a strong gust), with turbulence
export function wind(x: number, t: number) {
  return (0.22 + 0.05 * Math.sin(t * 0.9 - x * 0.003) + gustAt(x, t, 0)) * (1 + 0.14 * noise1(t * 2.6 + x * 0.008));
}
// the same wind seen through the inertia of a heavy trunk: slower to load, slower to recover
const windSlow = (x: number, t: number) => 0.22 + gustAt(x, t, 0.5);
// distance the air has carried something since t=0 (for particles riding the wind), tabulated
let WINT: Float32Array | null = null;
function windInt(t: number) {
  if (!WINT) { WINT = new Float32Array(60 * 40); let acc = 0; for (let i = 0; i < WINT.length; i++) { WINT[i] = acc; acc += (0.35 + wind(640, i / 60)) / 60; } }
  const f = Math.max(0, Math.min(WINT.length - 2, t * 60)), i = Math.floor(f);
  return WINT[i] + (WINT[i + 1] - WINT[i]) * (f - i);
}

// ---------- trees ----------
const TB = {x: 337, y: 1066}, TOPY = 200;
const TINTS = [
  'none',
  'hue-rotate(-14deg) saturate(1.18) brightness(1.08)',    // yellow-green, young leaves
  'hue-rotate(14deg) saturate(0.92) brightness(0.95)',     // blue-green
  'brightness(0.8) saturate(1.06)',                          // dark, dense
  'hue-rotate(-26deg) saturate(0.82) brightness(1.12)',     // olive, sun-bleached
];
type Part = {c: HTMLCanvasElement; leaf: boolean; tiles?: Int32Array; ts: number};
// a tree piece at this layer's scale: wood = full canvas; cluster = its own small canvas + pivot (tree units)
type VPiece = {kind: 'wood' | 'cluster'; c: HTMLCanvasElement; x: number; y: number; px: number; py: number; ph: number; rim: number; flecks: number[]; fc: string};
// cr: crown half-width in tree units (sizes the ground shadow); stiff: 0 tree .. 1 shrub (shrubs whip more)
type Inst = {x: number; base: number; sc: number; s: number; pieces: VPiece[]; lean: number; ph: number; cr: number; shrub: boolean;
  flat?: HTMLCanvasElement; top: number; ccx: number; ccy: number};   // flat: shrubs drawn whole (cloth sway); crown top / centre in tree units
// a planted tree: species + variant seed
type Pick = [string, number];
// species mixes (weights). Mostly green, with a few faded, autumn and blue-green trees for colour
const MIX: Record<string, number> = {oak: 3, linden: 2, poplar: 2, spread: 1.5, birch: 1.2, pine: 1.6, fir: 1.6, autumn: 1, faded: 1.2, gold: 1, lean: 0.8, teal: 1.5, rust: 0.5};
function pickFrom(r: () => number, mix: Record<string, number>, seeds = 3): Pick {
  const tot = Object.values(mix).reduce((a, b) => a + b, 0);
  let u = r() * tot;
  for (const [k, w] of Object.entries(mix)) { u -= w; if (u <= 0) return [k, 1 + Math.floor(r() * seeds)]; }
  return ['oak', 1];
}
// autumn / faded / rust trees keep their own colour: only the brightness tints apply to them
const tintFor = (sp: string, tn: number) => (['autumn', 'faded', 'rust', 'shrubDry'].includes(sp) && (tn === 1 || tn === 2 || tn === 4)) ? 0 : tn;

// canopy foliage (deep mood) is still drawn in small displaced tiles
function nonEmptyTiles(c: HTMLCanvasElement, ts: number): Int32Array {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, out: number[] = [];
  for (let sy = 0; sy < c.height; sy += ts) for (let sx = 0; sx < c.width; sx += ts) {
    let hit = false;
    for (let y = sy; y < Math.min(sy + ts, c.height) && !hit; y += 2) for (let x = sx; x < Math.min(sx + ts, c.width); x += 2) if (d[(y * c.width + x) * 4 + 3] > 8) { hit = true; break; }
    if (hit) out.push(sx, sy);
  }
  return Int32Array.from(out);
}
// u, v: position in the tree's own units (so clusters keep their size whatever the tree's scale); X: screen x for the gusts
function leafField(u: number, v: number, X: number, t: number, ph: number): [number, number] {
  const w = wind(X, t), g = 0.55 + 0.9 * Math.max(0, w);
  const dx = 0.3 + 0.55 * w + g * (0.5 * Math.sin(t * 2.3 - u * 0.016 + v * 0.01 + ph) + 0.33 * Math.sin(t * 4.9 + u * 0.043 - v * 0.035 + ph * 2) + 0.24 * Math.sin(t * 9.1 + u * 0.06 + v * 0.047 + ph * 3));
  const dy = g * (0.3 * Math.sin(t * 2.9 + u * 0.021 + v * 0.017 + ph) + 0.22 * Math.sin(t * 7.3 - u * 0.07 + v * 0.06 + ph * 1.7));
  return [dx, dy];
}
function drawWarped(g: C2, P: Part, ox: number, oy: number, sc: number, unit: number, A: number, t: number, ph: number, bendAt: (sy: number) => number) {
  const ts = P.ts, tl = P.tiles!, cw = P.c.width, ch = P.c.height, pad = Math.ceil((1 + 0.45 * A) / sc);   // overlap: no seams open between tiles
  for (let i = 0; i < tl.length; i += 2) {
    const sx = tl[i], sy = tl[i + 1], X = ox + (sx + ts / 2) * sc;
    if (X < -80 || X > W + 80) continue;
    const [dx, dy] = leafField((sx + ts / 2) / unit, (sy + ts / 2) / unit, X, t, ph);
    const x0 = Math.max(0, sx - pad), y0 = Math.max(0, sy - pad), w = Math.min(cw, sx + ts + pad) - x0, h = Math.min(ch, sy + ts + pad) - y0;
    g.drawImage(P.c, x0, y0, w, h, ox + x0 * sc + bendAt(sy + ts / 2) + dx * A, oy + y0 * sc + dy * A, w * sc, h * sc);
  }
}
type TreeLayer = {par: number; amp: number; strips: number; trees: Inst[]};

// a cluster canvas (drawn at 2 px per tree unit) brought to s px per tree unit, same look as the whole tree
function variantPiece(src: HTMLCanvasElement, s: number, filter: string, hz: number, blur: number) {
  const pad = Math.ceil(blur * 2) + 1, c = mk(src.width * s / 2 + pad * 2, src.height * s / 2 + pad * 2), g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const f = [filter, blur > 0 ? `blur(${blur}px)` : ''].filter((x) => x && x !== 'none').join(' ');
  g.filter = f || 'none'; g.drawImage(src, pad, pad, src.width * s / 2, src.height * s / 2); g.filter = 'none';
  if (hz > 0) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = css(hx(PAL.haze), hz); g.fillRect(0, 0, c.width, c.height); }
  (c as any).pad = pad;
  return c;
}
function variantCanvas(base: HTMLCanvasElement, s: number, filter: string, hz: number, blur: number) {
  const c = mk(720 * s, 1280 * s), g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const f = [filter, blur > 0 ? `blur(${blur}px)` : ''].filter((x) => x && x !== 'none').join(' ');
  g.filter = f || 'none'; g.drawImage(base, 0, 0, c.width, c.height); g.filter = 'none';
  if (hz > 0) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = css(hx(PAL.haze), hz); g.fillRect(0, 0, c.width, c.height); }
  return c;
}

// draw a tree bent: strip offsets grow toward the crown (f^1.7), so the trunk stays planted
function drawBent(g: C2, c: HTMLCanvasElement, x: number, base: number, sc: number, bend: number, strips: number) {
  const ch = c.height, by = (TB.y / 1280) * ch, top = (TOPY / 1280) * ch, bx = (TB.x / 720) * c.width;
  const sh = ch / strips;
  for (let i = 0; i < strips; i++) {
    const sy = i * sh, f = Math.max(0, (by - (sy + sh / 2)) / (by - top)), dx = bend * Math.pow(f, 1.7);
    const hh = Math.min(sh + 1, ch - sy);
    g.drawImage(c, 0, sy, c.width, hh, x - bx * sc + dx, base - by * sc + sy * sc, c.width * sc, hh * sc);
  }
}

// a cropped wood piece (variantPiece: origin P.x/P.y in tree units, padded), bent in strips like drawBent
function drawBentPiece(g: C2, P: VPiece, x: number, base: number, s: number, sc: number, bend: number, strips: number) {
  const c = P.c, pad = (c as any).pad ?? 0, sh = c.height / strips;
  for (let i = 0; i < strips; i++) {
    const sy = i * sh, v = P.y + (sy + sh / 2 - pad) / s, f = Math.max(0, (TB.y - v) / (TB.y - TOPY)), dx = bend * Math.pow(f, 2);
    const hh = Math.min(sh + 1, c.height - sy);
    g.drawImage(c, 0, sy, c.width, hh, x + (P.x - TB.x) * s * sc - pad * sc + dx, base + (P.y - TB.y) * s * sc + (sy - pad) * sc, c.width * sc, hh * sc);
  }
}

// ---------- ground ----------
function ground(g: C2, w: number, top: number, k: number, seed: number, pool = 0) {
  const r = rng(seed);
  const edge = (x: number) => top + Math.sin(x * 0.011 / k + seed) * 5 * k + Math.sin(x * 0.037 / k + seed * 2) * 2.5 * k;
  const path = () => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= w; x += 6) g.lineTo(x, edge(x)); g.lineTo(w, H); g.closePath(); };
  const gr = g.createLinearGradient(0, top, 0, H);
  gr.addColorStop(0, PAL.g[0]); gr.addColorStop(0.35, PAL.g[1]); gr.addColorStop(1, PAL.g[2]);
  g.fillStyle = gr; path(); g.fill();
  g.save(); path(); g.clip();
  g.filter = `blur(${Math.max(2, 10 * k)}px)`;
  for (let i = 0; i < w / (55 * Math.max(0.3, k)); i++) {
    const x = r() * w, y = top + 6 * k + r() * Math.min(H - top, 160 * k + 30), rx = (60 + r() * 170) * Math.max(0.3, k), ry = rx * (0.12 + r() * 0.1);
    g.fillStyle = r() < 0.55 ? PAL.blobD : PAL.blobL;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  }
  if (pool) {
    // the warm pool of sunlight in the clearing
    g.globalCompositeOperation = 'screen';
    const py = top + 40;
    const pg = g.createRadialGradient(0, 0, 6, 0, 0, 300);
    pg.addColorStop(0, 'rgba(255,236,150,0.75)'); pg.addColorStop(0.5, 'rgba(255,226,130,0.3)'); pg.addColorStop(1, 'rgba(255,226,130,0)');
    if (!PAL.deep) { g.save(); g.translate(pool, py); g.scale(1.6, 0.42); g.fillStyle = pg; g.fillRect(-320, -320, 640, 640); g.restore(); }
    else {
      // inside the forest: sun dapples, small flattened patches where light gets through the canopy
      for (let i = 0; i < 26 * k + 6; i++) {
        const dx = pool + (r() - 0.5) * 900 * k + (r() - 0.5) * 300, dy = top + 8 + Math.pow(r(), 1.5) * (H - top) * 0.8, rr = (20 + r() * 70) * Math.max(0.35, k);
        const dg = g.createRadialGradient(0, 0, 0, 0, 0, rr);
        const a = (0.25 + r() * 0.45) * (1 - Math.min(1, Math.abs(dx - pool) / (700 * k + 250)));
        dg.addColorStop(0, `rgba(255,232,150,${a})`); dg.addColorStop(0.6, `rgba(250,220,120,${a * 0.5})`); dg.addColorStop(1, 'rgba(250,220,120,0)');
        g.save(); g.translate(dx, dy); g.scale(1.9, 0.38); g.fillStyle = dg; g.fillRect(-rr, -rr, rr * 2, rr * 2); g.restore();
      }
    }
    g.globalCompositeOperation = 'source-over';
  }
  g.filter = 'none';
  g.lineCap = 'round';
  const n = Math.round(w * (H - top) / (90 * k * k + 30));
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = edge(x) + 2 + Math.pow(r(), 1.4) * (H - top), d = Math.min(1, (y - top) / (200 * k + 40));
    g.strokeStyle = css(lerpC(hx(PAL.sp[0]), hx(PAL.sp[1]), d * 0.8 + r() * 0.3), 0.35 + r() * 0.35);
    g.lineWidth = (1 + r() * 2.2) * Math.max(0.6, k); const len = (4 + r() * 12) * Math.max(0.5, k), a = (r() - 0.5) * 0.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  g.restore();
}
function bushes(g: C2, w: number, base: number, hgt: number, k: number, seed: number) {
  const r = rng(seed), top = (x: number) => base - hgt * (0.55 + 0.25 * Math.sin(x * 0.03 + seed) + 0.2 * Math.sin(x * 0.11 + seed * 3)) * (0.35 + 0.65 * Math.abs(Math.sin(x * 0.0055 + seed * 1.7)));
  const s = Math.max(1.2, 9 * k);
  g.fillStyle = PAL.bush[0]; g.beginPath(); g.moveTo(0, base + 4);
  for (let x = 0; x <= w; x += 4) g.lineTo(x, top(x) + s);
  g.lineTo(w, base + 4); g.closePath(); g.fill();
  const n = Math.round(w * hgt / (s * s * 0.9));
  for (let i = 0; i < n; i++) {
    const x = r() * w, t = top(x), y = t + Math.pow(r(), 0.8) * (base - t);
    const lit = Math.max(0, 1 - (y - t) / (base - t + 1));
    g.fillStyle = css(lerpC(hx(PAL.bush[1]), hx(PAL.bush[2]), Math.min(1, lit * (0.7 + r() * 0.5))));
    g.beginPath(); g.ellipse(x, y, s * (0.6 + r() * 0.6), s * (0.4 + r() * 0.4), r() * 3, 0, Math.PI * 2); g.fill();
  }
}
function haze(c: HTMLCanvasElement, amt: number) {
  if (amt <= 0) return;
  const g = c.getContext('2d')!; g.save(); g.globalCompositeOperation = 'source-atop';
  g.fillStyle = css(hx(PAL.haze), amt); g.fillRect(0, 0, c.width, c.height); g.restore();
}
function blurred(c: HTMLCanvasElement, px: number) {
  if (px <= 0) return c;
  const o = mk(c.width, c.height), g = o.getContext('2d')!; g.filter = `blur(${px}px)`; g.drawImage(c, 0, 0); return o;
}
const canvasFor = (par: number) => mk(W + Math.ceil(PAN * par) + 60, H);

// ---------- sky ----------
function sky(): HTMLCanvasElement {
  const c = canvasFor(0.03), g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, H * 0.7);
  if (PAL.deep) { gr.addColorStop(0, '#d8e6b0'); gr.addColorStop(0.5, '#e6eebe'); gr.addColorStop(1, '#cfe0a4'); }   // glowing fog behind the trees
  else { gr.addColorStop(0, '#1c66c6'); gr.addColorStop(0.4, '#4f9fe2'); gr.addColorStop(0.72, '#a9dbe8'); gr.addColorStop(0.9, '#cfeee4'); gr.addColorStop(1, '#ecf4dc'); }
  g.fillStyle = gr; g.fillRect(0, 0, c.width, H);
  // sun: warm glow, then the disc
  g.globalCompositeOperation = 'screen';
  for (const [rad, a] of [[420, 0.35], [190, 0.5], [70, 0.8]] as const) {
    const sg = g.createRadialGradient(SUN.x, SUN.y, 0, SUN.x, SUN.y, rad);
    sg.addColorStop(0, `rgba(255,246,214,${a})`); sg.addColorStop(1, 'rgba(255,246,214,0)');
    g.fillStyle = sg; g.fillRect(0, 0, c.width, H);
  }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fffdf2'; g.beginPath(); g.arc(SUN.x, SUN.y, 24, 0, Math.PI * 2); g.fill();
  return c;
}

// painterly cumulus: built from many overlapping puffs, each shaded as a volume (warm cream where it faces the sun,
// soft white body, cool lavender-blue turning away), lower puffs first so the domes stack up; a flat, cool base;
// brush dabs for texture. Small hazy clouds low in the sky give the scale.
function cumulus(g: C2, cx: number, base: number, sx: number, hz: number, seed: number, tall = 1) {
  const r = rng(seed), P: [number, number, number][] = [];
  const wide = tall < 0.9 ? 1.45 : 1;
  for (let i = 0; i < 16; i++) { const u = (r() * 2 - 1) * 0.66; P.push([cx + u * 210 * sx * wide, base - (16 + r() * 12) * sx, (24 + r() * 20) * sx * (1 - 0.3 * Math.abs(u))]); }
  for (let i = 0; i < 11; i++) { const u = (r() * 2 - 1) * 0.72; P.push([cx + u * 160 * sx * wide, base - (45 + r() * 45 * tall) * sx, (28 + r() * 30) * sx * (1 - 0.35 * Math.abs(u))]); }
  for (let i = 0; i < (tall < 0.9 ? 0 : 6); i++) { const u = (r() * 2 - 1) * 0.42; P.push([cx + u * 120 * sx - 18 * sx, base - (95 + r() * 60 * tall) * sx * tall, (26 + r() * 26) * sx]); }
  // cauliflower edge: small bumps around the upper outline of the big puffs
  const big = P.slice(16);
  for (let i = 0; i < 70; i++) {
    const [x, y, rad] = big[(r() * big.length) | 0], a = -Math.PI * (0.05 + r() * 0.9);
    P.push([x + Math.cos(a) * rad * 0.92, y + Math.sin(a) * rad * 0.92, rad * (0.16 + r() * 0.22)]);
  }
  const bw = 560 * sx, bh = 340 * sx * tall, q = mk(bw, bh + 20), k = q.getContext('2d')!;
  const ox = cx - bw / 2, oy = base - bh;
  // light direction: toward the sun, from above
  let lx = SUN.x - cx, ly = -260; const ll = Math.hypot(lx, ly); lx /= ll; ly /= ll;
  const disc = (c: C2, x: number, y: number, rad: number) => { c.moveTo(x - ox + rad, y - oy); c.arc(x - ox, y - oy, rad, 0, Math.PI * 2); };
  // 1. one silhouette
  k.fillStyle = '#fff'; k.beginPath(); for (const [x, y, rad] of P) disc(k, x, y, rad); k.fill();
  k.clearRect(0, bh - 6 * sx, bw, 40 * sx + 6);                 // a flatter underside
  // 2. one volume gradient across the whole mass: warm cream facing the sun -> cool lavender away from it
  k.globalCompositeOperation = 'source-atop';
  const cxl = bw / 2, cyl = bh * 0.55, R = Math.max(bw, bh) * 0.5;
  const vg = k.createLinearGradient(cxl + lx * R * 0.7, cyl + ly * R * 0.7, cxl - lx * R * 0.5, cyl - ly * R * 0.4);
  vg.addColorStop(0, '#fff6e2'); vg.addColorStop(0.45, '#f8f6f3'); vg.addColorStop(0.8, '#d7d9e9'); vg.addColorStop(1, '#adb4d2');
  k.fillStyle = vg; k.fillRect(0, 0, bw, bh + 20);
  // 3. lobes: under each big dome a soft cool shadow, on its sun side a soft warm rim (no outlines)
  const sh = mk(bw, bh + 20), sk = sh.getContext('2d')!;
  const lit = mk(bw, bh + 20), lk = lit.getContext('2d')!;
  for (const [x, y, rad] of [...big].sort((a, b) => b[1] - a[1])) {
    sk.globalCompositeOperation = 'source-over'; sk.fillStyle = 'rgba(128,136,180,0.32)'; sk.beginPath(); disc(sk, x - lx * rad * 0.25, y - ly * rad * 0.25 + rad * 0.15, rad); sk.fill();
    sk.globalCompositeOperation = 'destination-out'; sk.beginPath(); disc(sk, x, y, rad * 0.98); sk.fill();
    lk.globalCompositeOperation = 'source-over'; lk.fillStyle = 'rgba(255,247,228,0.55)'; lk.beginPath(); disc(lk, x, y, rad); lk.fill();
    lk.globalCompositeOperation = 'destination-out'; lk.beginPath(); disc(lk, x - lx * rad * 0.5, y - ly * rad * 0.5, rad * 1.05); lk.fill();
  }
  k.filter = `blur(${(3 * sx).toFixed(1)}px)`; k.drawImage(sh, 0, 0);
  k.filter = `blur(${(4 * sx).toFixed(1)}px)`; k.drawImage(lit, 0, 0); k.filter = 'none';
  // 4. flat cool base
  const bg = k.createLinearGradient(0, bh - 60 * sx, 0, bh);
  bg.addColorStop(0, 'rgba(130,138,182,0)'); bg.addColorStop(1, 'rgba(118,126,172,0.55)');
  k.fillStyle = bg; k.fillRect(0, 0, bw, bh + 20);
  // 5. brush texture: short soft strokes, warm in the light, cool in the shade
  for (let i = 0; i < 420 * sx; i++) {
    const x = r() * bw, y = r() * bh, side = ((x - cxl) * lx + (y - cyl) * ly) / R;
    k.fillStyle = side > -0.1 ? `rgba(255,249,236,${0.08 + r() * 0.14})` : `rgba(128,138,182,${0.06 + r() * 0.12})`;
    k.beginPath(); k.ellipse(x, y, (6 + r() * 14) * sx, (2 + r() * 4) * sx, (r() - 0.5) * 0.7, 0, Math.PI * 2); k.fill();
  }
  if (hz > 0) { k.fillStyle = `rgba(206,226,240,${hz})`; k.fillRect(0, 0, bw, bh + 20); }
  // wisps: thin painterly streaks trailing off the flat base and the downwind side (break up the round look)
  k.globalCompositeOperation = 'source-over';
  const wc = mk(bw, bh + 20), wk = wc.getContext('2d')!; wk.filter = `blur(${(2.6 * sx).toFixed(1)}px)`;
  for (let i = 0; i < (tall < 0.9 ? 4 : 9); i++) {
    const y = bh - (10 + r() * 44) * sx, xc = bw * (0.32 + r() * 0.4), len = (35 + r() * 70) * sx;
    wk.fillStyle = `rgba(${r() < 0.5 ? '246,244,240' : '214,218,236'},${0.1 + r() * 0.12})`;
    wk.beginPath(); wk.ellipse(xc, y, len, (2 + r() * 3.5) * sx, (r() - 0.5) * 0.06, 0, Math.PI * 2); wk.fill();
  }
  k.drawImage(wc, 0, 0);
  k.globalCompositeOperation = 'destination-out';
  const fb = k.createLinearGradient(0, bh - 10 * sx, 0, bh + 2);
  fb.addColorStop(0, 'rgba(0,0,0,0)'); fb.addColorStop(1, 'rgba(0,0,0,1)');
  k.fillStyle = fb; k.fillRect(0, bh - 10 * sx, bw, 40 * sx);
  g.save(); g.filter = `blur(${(0.7 + 1.6 * hz).toFixed(1)}px)`; g.drawImage(q, ox, oy); g.restore();
}
function clouds(): HTMLCanvasElement {
  const c = mk(W + 700, 420), g = c.getContext('2d')!;
  // far, small, hazy clouds near the horizon (drawn first, behind)
  const far: [number, number, number][] = [[60, 318, 0.22], [330, 306, 0.3], [600, 322, 0.18], [930, 300, 0.27], [1180, 316, 0.2], [1450, 304, 0.3], [1760, 318, 0.24]];
  far.forEach(([x, y, s], i) => cumulus(g, x, y, s, 0.42, 300 + i, 0.6));
  const mid: [number, number, number][] = [[1000, 262, 0.48], [1560, 270, 0.42], [250, 275, 0.4]];
  mid.forEach(([x, y, s], i) => cumulus(g, x, y, s, 0.2, 400 + i, 0.8));
  // the big towering ones
  cumulus(g, 760, 232, 1.2, 0, 31, 1.15);
  cumulus(g, 140, 238, 0.8, 0.05, 32, 1);
  cumulus(g, 1330, 226, 0.95, 0.04, 33, 1.1);
  cumulus(g, 1880, 240, 0.9, 0.05, 34, 1);
  return c;
}

// ---------- grass (animated) ----------
type Blade = {x: number; y: number; h: number; w: number; lean: number; flex: number; kind: number; c0: string; c1: string; t1: RGB; ph: number; par: number; head?: string};
function makeBlades(seed: number, w: number, y0: number, y1: number, n: number, size0: number, size1: number, par0: number, par1: number, hz: number, plain = false): Blade[] {
  const r = rng(seed), B: Blade[] = [];
  const dark = plain ? (PAL.deep ? ['#0e2415', '#122c19', '#0c2013', '#16321c'] : ['#1d4426', '#22502a', '#1a3d25', '#28572c']) : PAL.dark;
  const tip = plain ? (PAL.deep ? ['#2c5a26', '#244d22', '#33642a', '#2a5524', '#3d6f2e'] : ['#4f8f3a', '#3f7d34', '#5c9a40', '#477f36', '#6aa848']) : PAL.tip;
  const Hz = (c: string) => css(lerpC(hx(c), hx(PAL.haze), hz));
  for (let i = 0; i < n; i++) {
    const d = Math.pow(r(), 0.8), y = lerp(y0, y1, d), sz = lerp(size0, size1, d);
    const x = r() * w, clump = 0.55 + 0.45 * Math.abs(Math.sin(x * 0.02 + seed));
    if (!PAL.deep && onPath(plain ? x - 50 : x, plain ? 712 : y, r(), plain ? 1.2 : 1)) continue;
    const q = r(), kind = plain ? (q < 0.6 ? 0 : 1) : PAL.deep ? (q < 0.68 ? 0 : 1)   // forest floor: wider leaves, no flowers
      : q < 0.74 ? 0 : q < 0.9 ? 1 : q < 0.965 ? 2 : 3;   // a few seed stalks, rare flowers
    const h = sz * (kind === 1 ? 0.7 : kind >= 2 ? 1.5 : 1) * (0.55 + r() * 0.75) * clump * (plain ? 1 : 1.3);   // long, wind-combed grass
    const tc = tip[(r() * 5) | 0];
    B.push({x, y, h, w: Math.max(0.7, sz * (kind === 1 ? 0.14 : 0.06) * (0.7 + r() * 0.6)), lean: (r() - 0.5) * 0.3, flex: 0.2 + r() * 0.25,
      kind, c0: Hz(dark[(r() * 4) | 0]), c1: Hz(tc), t1: lerpC(hx(tc), hx(PAL.haze), hz), ph: r() * 6.28, par: lerp(par0, par1, d),
      head: kind === 3 ? Hz(r() < 0.6 ? '#f4c84a' : '#f6f3ea') : kind === 2 ? Hz('#dcd5a2') : undefined});
  }
  return B.sort((a, b) => a.y - b.y);
}
function drawBlades(g: C2, B: Blade[], t: number, p: number) {
  g.lineCap = 'round';
  for (const b of B) {
    const x = b.x - PAN * b.par * p;
    if (x < -60 || x > W + 60) continue;
    const wv = wind(b.x - PAN * b.par * p * 0.2, t), gk = Math.max(0, wv - 0.3);
    // storm grass: combed hard downwind, whipping fast around that lean; gusts flatten it further
    const a = Math.max(-0.35, Math.min(1.3, b.lean + 0.22 + (wv * 0.85 + (0.2 + 0.25 * gk) * Math.sin(t * 6.3 + b.ph + b.x * 0.04)) * b.flex * 2.2));
    const tx = x + Math.sin(a) * b.h * 0.95, ty = b.y - Math.cos(a) * b.h * 0.95;
    const cx = x + Math.sin(a * 0.35) * b.h * 0.55, cy = b.y - Math.cos(a * 0.35) * b.h * 0.55;
    // gust sheen: a passing gust bends the blades flat and shows their pale side
    const c1 = gk > 0.05 ? css(lerpC(b.t1, [246, 234, 172], Math.min(0.5, gk * 0.45))) : b.c1;   // warm golden sheen
    const gr = g.createLinearGradient(x, b.y, tx, ty); gr.addColorStop(0, b.c0); gr.addColorStop(1, c1);
    if (b.kind === 1) {
      // wide blade: a filled, tapering leaf
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - b.w, b.y); g.quadraticCurveTo(cx - b.w * 0.8, cy, tx, ty); g.quadraticCurveTo(cx + b.w * 1.1, cy, x + b.w, b.y); g.closePath(); g.fill();
      continue;
    }
    g.strokeStyle = gr; g.lineWidth = b.w;
    g.beginPath(); g.moveTo(x, b.y); g.quadraticCurveTo(cx, cy, tx, ty); g.stroke();
    if (b.kind === 2) { g.fillStyle = b.head!; g.beginPath(); g.ellipse(tx, ty, b.w * 1.1, b.w * 3, Math.atan2(ty - cy, tx - cx) + Math.PI / 2, 0, Math.PI * 2); g.fill(); }
    if (b.kind === 3) {
      const s = Math.max(1.4, b.w * 2.6);
      g.fillStyle = b.head!;
      for (let k = 0; k < 5; k++) { const a = k * 1.2566 + b.ph; g.beginPath(); g.ellipse(tx + Math.cos(a) * s * 0.8, ty + Math.sin(a) * s * 0.55, s * 0.62, s * 0.42, a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#d9822b'; g.beginPath(); g.arc(tx, ty, s * 0.4, 0, Math.PI * 2); g.fill();
    }
  }
}

// ---------- flying leaves ----------
// storm leaves: torn off and tumbling fast downwind, mixed greens and autumn colours. 'far' and 'near' depths, and
// a few 'hero' leaves right at the lens (big, quick, out of focus)
function flyingLeaves(g: C2, t: number, p: number, depth: 'far' | 'near' | 'hero') {
  const r = rng(depth === 'near' ? 901 : depth === 'far' ? 777 : 313);
  const n = depth === 'far' ? 70 : depth === 'near' ? 28 : 5;
  const cols = ['#7fb94e', '#a8d46a', '#5f9a3e', '#d9c75a', '#c99a48', '#d8862f', '#b5492c', '#e2b545'];
  for (let i = 0; i < n; i++) {
    const d = depth === 'far' ? 0.45 + r() * 1.0 : depth === 'near' ? 1.6 + r() * 1.4 : 4.5 + r() * 3;
    const x0 = r() * (W + 400), y0 = r() * H, vx = (120 + r() * 110) * d, vy = (8 + r() * 30) * d, fr = 1.8 + r() * 2.8, ph = r() * 6.28, col = cols[(r() * 8) | 0];
    const span = W + 400 + d * 60;
    const at = (tt: number): [number, number] => {
      const x = x0 + vx * windInt(tt) + 30 * d * Math.sin(tt * fr * 0.6 + ph) - PAN * p * d * 0.7;   // carried by the gusts: surge, then coast
      const y = y0 + vy * tt + 22 * d * Math.sin(tt * fr * 0.8 + ph) + 10 * d * Math.sin(tt * fr * 2.1 + ph * 2);
      return [x, y];
    };
    const draw = (tt: number, alpha: number, ox: number, oy: number) => {
      let [x, y] = at(tt); x += ox; y += oy;
      x = ((x + 200) % span + span) % span - 200; y = ((y + 60) % (H + 120) + H + 120) % (H + 120) - 60;
      const flip = Math.cos(tt * fr * 1.6 + ph), s = 4.4 * d;
      g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(tt * fr * 0.9 + ph); g.scale(1, Math.max(0.1, Math.abs(flip)));
      if (depth === 'hero') g.filter = `blur(${(d * 0.6).toFixed(1)}px)`;
      const c = hx(col); g.fillStyle = css(flip > 0 ? c : lerpC(c, [60, 60, 40], 0.3));
      g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * 0.2, -s * 0.8, s, 0); g.quadraticCurveTo(-s * 0.2, s * 0.7, -s, 0); g.fill();
      if (s > 5) {   // midrib and stem
        g.strokeStyle = css(lerpC(c, [50, 40, 25], 0.45)); g.lineWidth = Math.max(0.6, s * 0.07);
        g.beginPath(); g.moveTo(-s * 1.25, 0); g.lineTo(s * 0.85, 0); g.stroke();
      }
      g.restore();
    };
    if (depth !== 'far') {
      // directional streak: the leaf as it was a moment ago, fading behind it along its path (shutter blur)
      const [xa, ya] = at(t);
      for (let q = 4; q >= 1; q--) {
        const tb = t - q * 0.011, [xb, yb] = at(tb);
        if (Math.hypot(xa - xb, ya - yb) < 1.5) continue;
        draw(tb, 0.16 * (5 - q) / 4, 0, 0);
      }
    }
    draw(t, 1, 0, 0);
  }
}

// ---------- light ----------
function shaftCanvas(seed: number) {
  const c = mk(W + 80, H), g = c.getContext('2d')!, r = rng(seed);
  g.filter = PAL.deep ? 'blur(7px)' : 'blur(10px)';
  for (let i = 0; i < (PAL.deep ? 9 : 6); i++) {
    const a = PAL.deep ? 0.62 + r() * 0.75 : 0.75 + r() * 0.75, wdt = PAL.deep ? 0.012 + r() * 0.035 : 0.025 + r() * 0.05, len = 1000;
    const inten = PAL.deep ? 0.34 + r() * 0.3 : 0.18 + r() * 0.14;
    const x1 = SUN.x + Math.cos(a - wdt) * len, y1 = SUN.y + Math.sin(a - wdt) * len, x2 = SUN.x + Math.cos(a + wdt) * len, y2 = SUN.y + Math.sin(a + wdt) * len;
    const lg = g.createLinearGradient(SUN.x, SUN.y, SUN.x + Math.cos(a) * 700, SUN.y + Math.sin(a) * 700);
    lg.addColorStop(0, 'rgba(255,240,190,0)'); lg.addColorStop(0.2, `rgba(255,240,190,${inten})`); lg.addColorStop(0.75, `rgba(255,236,170,${inten * 0.5})`); lg.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = lg; g.beginPath(); g.moveTo(SUN.x, SUN.y); g.lineTo(x1, y1); g.lineTo(x2, y2); g.closePath(); g.fill();
  }
  return c;
}

// ---------- deep forest: canopy overhead + dust in the light ----------
// leaf masses hanging into the top of frame, open around the sun's gap; leaves near the gap glow (backlit)
function canopy(seed: number, par: number, size: number, front: boolean) {
  const c = mk(W + PAN * par + 120, 330), g = c.getContext('2d')!, r = rng(seed);
  const gap = SUN.x + PAN * par * 0.5;
  const leaf = (x: number, y: number, s: number, a: number) => {
    g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.62, s, 0); g.quadraticCurveTo(0, s * 0.62, -s, 0); g.fill(); g.restore();
  };
  for (let x = -60; x < c.width + 60; x += 34 + r() * 50) {
    const gd = Math.abs(x - gap), inGap = gd < (front ? 230 : 170);
    if (inGap && r() < 0.85) continue;
    const R = (front ? 80 : 55) + r() * (front ? 90 : 60);
    const cy = -R * 0.35 + r() * (front ? 70 : 50) + Math.min(1, gd / 600) * (front ? 40 : 25);
    const n = Math.round(R * (front ? 2.4 : 2.0));
    for (let i = 0; i < n; i++) {
      const u = r() * 6.283, d = Math.sqrt(r()), lx = x + Math.cos(u) * R * d, ly = cy + Math.sin(u) * R * 0.62 * d;
      const glow = Math.max(0, 1 - Math.abs(lx - gap) / 420) * (ly > cy ? 0.6 : 1);
      const lowerRim = Math.max(0, (ly - cy) / (R * 0.62));
      if (r() < glow * 0.5) g.fillStyle = css(lerpC(hx('#3c6a2a'), hx('#a8cc58'), glow * (0.5 + r() * 0.5)), 0.9);   // backlit, translucent
      else g.fillStyle = css(lerpC(hx(front ? '#0a1a12' : '#163222'), hx(front ? '#1f3d26' : '#2f5634'), (1 - lowerRim) * 0.6 + r() * 0.4));
      leaf(lx, ly, size * (0.7 + r() * 0.6), r() * 6.283);
    }
    // a few hanging sprigs below the mass
    for (let k = 0; k < (front ? 3 : 2); k++) {
      if (r() < 0.4) continue;
      const sx = x + (r() - 0.5) * R, len = 30 + r() * (front ? 110 : 70);
      g.strokeStyle = front ? '#0d1f15' : '#1a3424'; g.lineWidth = front ? 2 : 1.2; g.beginPath(); g.moveTo(sx, cy + R * 0.3); g.quadraticCurveTo(sx + 8, cy + R * 0.3 + len * 0.5, sx + 4, cy + R * 0.3 + len); g.stroke();
      for (let j = 0; j < len / 7; j++) { g.fillStyle = css(lerpC(hx('#0e2216'), hx('#2b5030'), r()), 1); leaf(sx + 3 + (r() - 0.5) * 10, cy + R * 0.3 + j * 7, size * 0.6, r() * 6.28); }
    }
  }
  return front ? c : blurred(c, 0.8);
}
function motes(g: C2, t: number, p: number, n = 130, k = 1) {
  const r = rng(404);
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = k;
  for (let i = 0; i < n; i++) {
    const a = 0.62 + r() * 0.75, d = 140 + r() * 620, ph = r() * 6.28, sz = 0.7 + Math.pow(r(), 2) * 2.2, dep = 0.3 + r() * 0.7;
    let x = SUN.x + Math.cos(a) * d + 14 * Math.sin(t * 0.35 + ph) + t * 5 * dep - PAN * p * dep * 0.6;
    const y = SUN.y + Math.sin(a) * d + 10 * Math.sin(t * 0.5 + ph * 1.3) - t * 2.5 * dep;
    x = ((x % (W + 100)) + W + 100) % (W + 100) - 50;
    const al = (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 1.6 + ph * 3))) * Math.max(0.2, 1 - d / 900);
    g.fillStyle = `rgba(255,242,200,${al * 0.18})`; g.beginPath(); g.arc(x, y, sz * 3, 0, 6.283); g.fill();
    g.fillStyle = `rgba(255,246,214,${al * 0.85})`; g.beginPath(); g.arc(x, y, sz, 0, 6.283); g.fill();
  }
  g.restore();
}

// ---------- scene ----------
export type Scene = {
  pal: Pal; canopy?: Part[]; set?: {hills: HTMLCanvasElement; tsh: HTMLCanvasElement; csh: HTMLCanvasElement};
  sky: HTMLCanvasElement; clouds: HTMLCanvasElement; statics: {c: HTMLCanvasElement; par: number}[];
  mid: {back: HTMLCanvasElement; front: HTMLCanvasElement; trees: TreeLayer; bushes: TreeLayer; blades: Blade[]};
  near: {back: HTMLCanvasElement; front: HTMLCanvasElement; trees: TreeLayer; bushes: TreeLayer; blades: Blade[]};
  hero: TreeLayer; fg: Blade[]; shafts: [HTMLCanvasElement, HTMLCanvasElement];
};

export function paintForest(mood: Mood = 'meadow'): Scene {
  PAL = PALS[mood];
  const D = PAL.deep;
  // flat trees (far static layers) are kept at half resolution: they are only ever drawn small
  const halfs = new Map<string, HTMLCanvasElement>();
  const tree = (pk: Pick) => {
    const key = pk.join('#');
    if (!halfs.has(key)) {
      const f = buildTree(pk[1], SPECIES[pk[0]]), h = mk(720, 1280), hg = h.getContext('2d')!;
      hg.imageSmoothingQuality = 'high'; hg.drawImage(f, 0, 0, 720, 1280); halfs.set(key, h);
    }
    return halfs.get(key)!;
  };
  const vcache = new Map<string, HTMLCanvasElement>();
  const variant = (pk: Pick, tint: number, s: number, mood: string, hz: number, blur: number) => {
    const key = `${pk.join('#')}|${tint}|${s}|${mood}|${hz}|${blur}`;
    if (!vcache.has(key)) vcache.set(key, variantCanvas(tree(pk), s, [TINTS[tint], mood].filter((x) => x !== 'none').join(' ') || 'none', hz, blur));
    return vcache.get(key)!;
  };
  // shrubs have no real branches: drawn whole and swayed like heavy cloth (see drawCloth)
  const fcache = new Map<string, HTMLCanvasElement>();
  const flatAt = (pk: Pick, tint: number, s: number, mood: string, hz: number, blur: number) => {
    const key = `${pk.join('#')}|${tint}|${s}|${mood}|${hz}|${blur}`;
    if (!fcache.has(key)) fcache.set(key, variantCanvas(buildTree(pk[1], SPECIES[pk[0]]), s, [TINTS[tint], mood].filter((x) => x !== 'none').join(' ') || 'none', hz, blur));
    return fcache.get(key)!;
  };
  const pbases = new Map<string, ReturnType<typeof buildTreePieces>>();
  const pcache = new Map<string, VPiece[]>();
  // every piece through the same tint / haze / blur, at this layer's scale (s = canvas px per tree unit)
  const pieces = (pk: Pick, tint: number, s: number, mood: string, hz: number, blur: number): VPiece[] => {
    const key = `${pk.join('#')}|${tint}|${s}|${mood}|${hz}|${blur}`;
    if (!pcache.has(key)) {
      const bk = pk.join('#');
      if (!pbases.has(bk)) pbases.set(bk, buildTreePieces(pk[1], SPECIES[pk[0]]));
      const f = [TINTS[tint], mood].filter((x) => x !== 'none').join(' ') || 'none';
      pcache.set(key, pbases.get(bk)!.map((P) => ({...P, c: variantPiece(P.c, s, f, hz, blur)})));
    }
    return pcache.get(key)!;
  };
  // far layers: painted once (their sway would be sub-pixel)
  const statics: {c: HTMLCanvasElement; par: number}[] = [];
  for (const sp of [
    {par: 0.1, k: 0.11, base: 440, gap: 20, jit: 14, hz: D ? 0.7 : 0.6, blur: 1.2, rows: 3, step: 4, seed: 10, bush: 32},
    {par: 0.18, k: 0.17, base: 462, gap: D ? 30 : 38, jit: 26, hz: D ? 0.52 : 0.44, blur: 0.8, rows: D ? 3 : 2, step: 7, seed: 11, bush: 32},
  ]) {
    const c = canvasFor(sp.par), g = c.getContext('2d')!, r = rng(sp.seed);
    ground(g, c.width, sp.base - 4, sp.k, sp.seed);
    const pl: [number, number, Pick, number, number][] = [];
    if (D) {
      for (let row = 0; row < sp.rows; row++)
        for (let x = -sp.gap + r() * sp.gap + row * sp.gap * 0.5; x < c.width + sp.gap; x += sp.gap + (r() - 0.5) * sp.jit)
          pl.push([x, sp.base - (sp.rows - 1 - row) * sp.step + (r() - 0.3) * 4, pickFrom(r, MIX), (r() * 5) | 0, (0.7 + 0.5 * r()) / 1.25]);
    } else {
      // irregular groves: clumps of 2-8 trees, taller in the middle of a clump, open gaps between (the hills show)
      for (let x = -sp.gap * 2 + r() * sp.gap; x < c.width + sp.gap;) {
        const n = 2 + Math.floor(r() * 7), big = 0.55 + 0.75 * Math.pow(r(), 1.3);
        for (let i = 0; i < n; i++) {
          const prof = 0.6 + 0.55 * Math.sin(Math.PI * (i + 0.5) / n);
          pl.push([x, sp.base - Math.floor(r() * sp.rows) * sp.step + (r() - 0.3) * 5, pickFrom(r, MIX), (r() * 5) | 0, big * prof * (0.75 + 0.35 * r()) / 1.25]);
          x += sp.gap * (0.45 + 0.55 * r());
        }
        x += r() < 0.65 ? sp.gap * (1.5 + r() * 4.5) : sp.gap * 0.6;
      }
    }
    pl.sort((a, b) => a[1] - b[1]);
    const vs = sp.k * 1.25;
    for (const [x, b, pk, tn, sc] of pl) drawBent(g, variant(pk, tintFor(pk[0], tn), vs, 'none', 0, 0), x, b, sc, (r() - 0.35) * 30 * sp.k, 6);
    bushes(g, c.width, sp.base + 2, sp.bush, sp.k, sp.seed + 7);
    const front = canvasFor(sp.par); ground(front.getContext('2d')!, c.width, sp.base + 3 * sp.k + 2, sp.k, sp.seed + 50); g.drawImage(front, 0, 0);
    haze(c, sp.hz);
    statics.push({c: blurred(c, sp.blur), par: sp.par});
  }
  vcache.clear(); halfs.clear();

  // animated tree layers
  type LO = {clump?: boolean; hedge?: boolean; par: number; k: number; base: number; xs?: number[]; gap?: number; jit?: number; rows?: number; step?: number; hz: number; blur: number; mood: string; amp: number; strips: number; seed: number; picks?: Pick[]; mix?: Record<string, number>; scs?: number[]};
  const layer = (o: LO): TreeLayer => {
    const r = rng(o.seed), trees: Inst[] = [], vs = o.k * 1.25, mix = o.mix ?? MIX;
    const add = (x: number, b: number, pk: Pick) => {
      const tn = (r() * 5) | 0, sp = SPECIES[pk[0]], shrub = !!sp.stems, tall = o.clump && ['pine', 'poplar', 'fir'].includes(pk[0]);
      trees.push({x, base: b, sc: (0.74 + 0.5 * r()) / 1.25 * (tall ? 0.74 : 1), s: vs, lean: (r() - 0.3) * 0.09, ph: r() * 6.28, cr: sp.rx, shrub,
        pieces: shrub ? [] : pieces(pk, tintFor(pk[0], tn), vs, o.mood, o.hz, o.blur),
        flat: shrub ? flatAt(pk, tintFor(pk[0], tn), vs, o.mood, o.hz, o.blur) : undefined,
        top: sp.cy - sp.ryT, ccx: sp.cx ?? 333 + (sp.lean ?? 0), ccy: sp.cy});
    };
    if (o.xs) o.xs.forEach((x, i) => { add(x, o.base + (r() - 0.5) * 8 * o.k, o.picks ? o.picks[i % o.picks.length] : pickFrom(r, mix)); if (o.scs) trees[trees.length - 1].sc = o.scs[i % o.scs.length]; });
    else if (o.hedge) {
      // a loose hedge row of shrubs: overlapping clumps with now and then a gap
      for (let x = -60 + r() * 40; x < W + PAN * o.par + 60; x += o.gap! * (0.35 + 0.75 * r())) {
        if (r() < 0.34) { x += o.gap! * (0.8 + 1.4 * r()); continue; }
        add(x, o.base + (r() - 0.5) * 6 * o.k, pickFrom(r, mix, 4));
        trees[trees.length - 1].sc = 0.3 + 0.38 * r();
      }
    }
    else if (o.clump) {
      // groves: 1-5 trees of mixed size, then an open gap where the far groves and the hills show
      for (let x = -o.gap! + r() * o.gap!; x < W + PAN * o.par + o.gap!;) {
        const n = 1 + Math.floor(r() * 5), big = 0.6 + 0.7 * Math.pow(r(), 1.2);
        for (let i = 0; i < n; i++) {
          add(x, o.base - Math.floor(r() * (o.rows ?? 1)) * (o.step ?? 0) + (r() - 0.3) * 12 * o.k, pickFrom(r, mix));
          trees[trees.length - 1].sc *= big * (0.6 + 0.5 * Math.sin(Math.PI * (i + 0.5) / n)) * (0.85 + 0.3 * r());
          x += o.gap! * (0.35 + 0.45 * r());
        }
        x += o.gap! * (1.2 + r() * 3.2);
      }
    }
    else for (let row = 0; row < (o.rows ?? 1); row++)
      for (let x = -o.gap! + r() * o.gap! + row * o.gap! * 0.5; x < W + PAN * o.par + o.gap!; x += o.gap! + (r() - 0.5) * o.jit!)
        add(x, o.base - ((o.rows ?? 1) - 1 - row) * (o.step ?? 0) + (r() - 0.3) * 12 * o.k, pickFrom(r, mix));
    trees.sort((a, b) => a.base - b.base);
    pbases.clear();                                                   // full-resolution pieces are not needed again
    return {par: o.par, amp: o.amp, strips: o.strips, trees};
  };
  const SHRUBS = {shrub: 2, shrubDry: 1};
  const midT = layer({clump: !D, par: 0.36, k: 0.27, base: 502, gap: D ? 70 : 88, jit: 60, rows: 2, step: 12, hz: PAL.hz[0], blur: 0.5, mood: PAL.tree[0], amp: 1.4, strips: 14, seed: 12});
  const midB = layer({hedge: true, par: 0.36, k: 0.27, base: 506, gap: 74, hz: PAL.hz[0], blur: 0.4, mood: PAL.tree[0], amp: 1.6, strips: 6, seed: 17, mix: SHRUBS});
  const nearT = layer({par: 0.62, k: 0.46, base: 584, xs: D ? [-70, 80, 225, 380, 930, 1080, 1230, 1380, 1520] : [-70, 80, 225, 1000, 1150, 1310, 1460], hz: PAL.hz[1], blur: 0, mood: PAL.tree[1], amp: 3.6, strips: 26, seed: 13,
    picks: D ? undefined : [['teal', 2], ['fir', 1], ['faded', 2], ['birch', 2], ['autumn', 1], ['linden', 3], ['pine', 2]]});
  const nearB = layer({par: 0.62, k: 0.46, base: 592, xs: D ? [] : [452, 1120, 1236], hz: PAL.hz[1], blur: 0, mood: PAL.tree[1], amp: 3.6, strips: 8, seed: 18, picks: [['shrub', 2], ['shrubDry', 1], ['shrub', 3]], scs: [0.46, 0.42, 0.55]});
  const heroT = layer({par: 1.0, k: 0.84, base: 800, xs: D ? [120, 1060, 1380] : [120, 1350], picks: D ? [['oak', 6], ['oak', 3], ['oak', 8]] : [['oak', 6], ['gold', 3]], hz: 0, blur: 0, mood: PAL.tree[2], amp: 7, strips: 36, seed: 14});

  const strip = (par: number, k: number, base: number, seed: number, pool: number, hz: number, bush = 0) => {
    const back = canvasFor(par), front = canvasFor(par);
    ground(back.getContext('2d')!, back.width, base - 4, k, seed, pool);
    const fgx = front.getContext('2d')!;
    if (bush) bushes(fgx, front.width, base + 2, bush, k, seed + 7);
    ground(fgx, front.width, base + 3 * k + 2, k, seed + 50, pool);
    haze(back, hz); haze(front, hz);
    return {back, front};
  };
  const midS = strip(0.36, 0.27, 502, 12, 640 + PAN * 0.36 * 0.5, D ? 0.1 : 0.22);
  const nearS = strip(0.62, 0.46, 584, 13, 650 + PAN * 0.62 * 0.5, 0);

  return {
    pal: PAL, canopy: D ? [canopy(71, 0.75, 8, false), canopy(72, 1.25, 13, true)].map((c) => ({c, leaf: true, ts: 12, tiles: nonEmptyTiles(c, 12)})) : undefined,
    set: D ? undefined : {hills: hills(), tsh: treeShadowTex(), csh: cloudShadowTex()},
    sky: sky(), clouds: D ? mk(1, 1) : clouds(), statics,
    mid: {...midS, trees: midT, bushes: midB, blades: makeBlades(21, W + PAN + 80, 500, 592, 2400, 9, 18, 0.36, 0.58, 0.16)},
    near: {...nearS, trees: nearT, bushes: nearB, blades: makeBlades(22, W + PAN * 1.2 + 120, 582, 745, 4600, 16, 50, 0.556, 1.15, 0)},
    hero: heroT,
    fg: makeBlades(23, W + PAN * 1.5 + 200, 724, 770, 300, 90, 190, 1.4, 1.5, 0, true),
    shafts: [shaftCanvas(55), shaftCanvas(56)],
  };
}

// Hierarchical wind, per tree:
// 1. trunk + main limbs: one rigid lean from the base, driven by the SLOW wind (inertia), always downwind
// 2. each foliage cluster: rotates rigidly about its branch joint - a downwind set from the gust, plus its own
//    desynchronised sway (own frequency and phase), so neighbouring clumps jostle instead of rippling like cloth
// 3. flutter: fast noise rotation + jitter on top, stronger for clusters on the crown's outline; single leaves flip
function drawTrees(g: C2, L: TreeLayer, t: number, p: number) {
  for (const tr of L.trees) {
    const x = tr.x - PAN * L.par * p;
    if (x < -500 || x > W + 500) continue;
    const m = tr.s * tr.sc;                                         // tree unit -> screen px
    contactShadow(g, x, tr.base, (tr.shrub ? tr.cr * 0.95 : 46) * m);
    if (tr.flat) { drawCloth(g, tr, x, t); continue; }
    const h = 1280 * m, ws = windSlow(tr.x, t);
    // the whole tree leans downwind with the gust (same timing as the grass), top-weighted
    const bend = tr.lean * h + L.amp * 2.6 * (ws - 0.22) + L.amp * 0.12 * noise1(t * 0.45 + tr.ph);
    const bendAt = (v: number) => bend * Math.pow(Math.max(0, (TB.y - v) / (TB.y - TOPY)), 2);
    const sx = (u: number) => x + (u - TB.x) * m, sy = (v: number) => tr.base + (v - TB.y) * m;
    for (const P of tr.pieces) {
      if (P.kind === 'wood') { drawBentPiece(g, P, x, tr.base, tr.s, tr.sc, bend, L.strips); continue; }
      const G = wind(sx(P.px), t), ph = P.ph * 6.283 + tr.ph;
      const cy = P.y + (P.c.height / tr.s) * 0.5;                   // rough cluster centre height vs. its pivot
      const up = cy < P.py ? 1 : -1;                                // rotate so the clump itself goes downwind
      const fq = 1.1 + 0.8 * P.ph;                                  // slow, heavy sway: the grass's pace
      const set = up * 0.075 * G;
      const sway = (0.025 + 0.05 * G) * (Math.sin(t * fq + ph) + 0.45 * Math.sin(t * fq * 2.3 + ph * 1.7));
      const flut = (0.01 + 0.028 * P.rim) * (0.4 + G) * noise1(t * (2.8 + 1.6 * P.ph) + ph * 13);
      const th = (set + sway + flut) * (L.amp / 7 * 0.6 + 0.4);
      const jx = (0.4 + P.rim) * G * noise1(t * 2.6 + ph * 7) * L.amp * 0.07, jy = 0.6 * G * noise1(t * 2.2 + ph * 5) * L.amp * 0.05;
      const pxs = sx(P.px) + bendAt(P.py) + jx, pys = sy(P.py) + jy;
      const pad = (P.c as any).pad ?? 0;
      g.save(); g.translate(pxs, pys); g.rotate(th);
      g.drawImage(P.c, (P.x - P.px) * m - pad * tr.sc, (P.y - P.py) * m - pad * tr.sc, P.c.width * tr.sc, P.c.height * tr.sc);
      // single leaves flipping over in the gusts: a pale underside flashing for a moment
      const ls = Math.max(0.9, 4 * m);
      for (let i = 0; i < P.flecks.length; i += 2) {
        const hv = Math.sin(P.flecks[i] * 12.9898 + P.flecks[i + 1] * 78.233) * 43758.5453, s = hv - Math.floor(hv);
        const fl = Math.sin(t * (3 + 3 * s) + s * 97);
        const al = Math.max(0, (fl - 0.8) / 0.2) * Math.max(0, G - 0.4) * 0.6;
        if (al < 0.04) continue;
        g.fillStyle = P.fc; g.globalAlpha = Math.min(0.8, al);
        g.beginPath(); g.ellipse((P.flecks[i] - P.px) * m, (P.flecks[i + 1] - P.py) * m, ls, ls * 0.45 * Math.abs(fl), s * 6.28, 0, 6.283); g.fill(); g.globalAlpha = 1;
      }
      g.restore();
    }
  }
}

// dark contact shadow where a trunk or a shrub meets the ground (anchors it)
function contactShadow(g: C2, x: number, y: number, rx: number) {
  if (rx < 1) return;
  g.save(); g.globalCompositeOperation = 'multiply'; g.translate(x, y); g.scale(1, 0.24);
  const cg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  cg.addColorStop(0, 'rgba(34,48,66,0.62)'); cg.addColorStop(0.55, 'rgba(60,80,92,0.28)'); cg.addColorStop(1, 'rgba(90,110,110,0)');
  g.fillStyle = cg; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
}
// a shrub swayed like heavy cloth: no pieces, no pivots. Thin horizontal strips shift downwind, more toward the top,
// with one slow wave running up through the clump; the base stays planted. Subtle by design.
function drawCloth(g: C2, tr: Inst, x: number, t: number) {
  const c = tr.flat!, k = c.width / 720, sc = tr.sc;                // canvas px per tree unit = tr.s
  const top = tr.top - 40, wpx = tr.cr * 2 * tr.s * sc;
  const G = wind(x, t), Gs = windSlow(tr.x, t);
  const lean = wpx * 0.035 * (Gs - 0.22), wave = wpx * 0.012 * (0.35 + G);
  const y0 = Math.floor(top * k), y1 = Math.ceil(1070 * k), st = Math.max(2, Math.round(3 / sc));
  for (let sy = y0; sy < y1; sy += st) {
    const v = (sy + st / 2) / k, f = Math.max(0, Math.min(1, (1066 - v) / (1066 - top)));
    const dx = (lean * Math.pow(f, 1.4) + wave * f * Math.sin(t * 1.9 - f * 2.6 + tr.ph) + wave * 0.4 * f * Math.sin(t * 3.1 - f * 4 + tr.ph * 2));
    const dy = -wave * 0.25 * f * f * Math.max(0, Math.sin(t * 1.9 - f * 2.6 + tr.ph));   // the top lifts a touch as the wave passes
    g.drawImage(c, 0, sy, c.width, st + 1, x - TB.x * k * sc + dx, tr.base + (sy / k - TB.y) * k * sc + dy, c.width * sc, (st + 1) * sc);
  }
}

// dappled shadow on the ground under each tree, thrown a little toward the camera and away from the sun; the
// dapples shift with the crown in the wind
function drawTreeShadows(g: C2, L: TreeLayer, tex: HTMLCanvasElement, t: number, p: number, alpha: number) {
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha;
  for (const tr of L.trees) {
    const x = tr.x - PAN * L.par * p;
    if (x < -500 || x > W + 500) continue;
    const R = tr.cr * 0.96 * tr.s * tr.sc, G = wind(x, t);
    const cx = x + R * 0.22 + G * R * 0.05 + R * 0.02 * noise1(t * 2 + tr.ph);
    g.drawImage(tex, cx - R * 1.15, tr.base - R * 0.12, R * 2.3, R * 0.5);
  }
  g.restore();
}

let FGC: HTMLCanvasElement | null = null, BLM: HTMLCanvasElement | null = null;
// ---- layer buffers: a layer is drawn on its own canvas (same transform), treated, then laid on the frame ----
const BUF: HTMLCanvasElement[] = [];
const buf = (i: number) => { while (BUF.length <= i) BUF.push(mk(W, H)); const c = BUF[i]; const k = c.getContext('2d')!; k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.globalAlpha = 1; k.filter = 'none'; k.clearRect(0, 0, W, H); return c; };
function layerBuf(g: C2, draw: (b: C2) => void, treat: (B: HTMLCanvasElement) => void) {
  const B = buf(0), b = B.getContext('2d')!;
  b.setTransform(g.getTransform()); draw(b); b.setTransform(1, 0, 0, 1, 0, 0);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  treat(B);
  g.drawImage(B, 0, 0);
  g.restore();
  if (PENDING_RIM) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen'; g.globalAlpha = PENDING_RIM[1]; g.drawImage(PENDING_RIM[0], 0, 0); g.restore(); PENDING_RIM = null; }
}
// light wrap: the sky's colour bleeds a little into the edges of distant trees, and the edges soften
function lightWrap(B: HTMLCanvasElement, amt: number) {
  const E = buf(1), e = E.getContext('2d')!;
  e.drawImage(B, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = '#d6ebee'; e.fillRect(0, 0, W, H);
  e.globalCompositeOperation = 'destination-out'; e.filter = 'blur(3px)'; e.drawImage(B, 0, 0); e.filter = 'none';
  const b = B.getContext('2d')!; b.save(); b.globalCompositeOperation = 'source-atop'; b.globalAlpha = amt; b.drawImage(E, 0, 0); b.restore();
  const T = buf(2), tk = T.getContext('2d')!; tk.filter = 'blur(0.6px)'; tk.drawImage(B, 0, 0); tk.filter = 'none';
  b.clearRect(0, 0, W, H); b.drawImage(T, 0, 0);
}
// deepen each crown's core toward cool teal / indigo (the light can't reach the middle of a big tree)
function coreShade(B: HTMLCanvasElement, L: TreeLayer, a: number, p: number, z: number) {
  const b = B.getContext('2d')!, Z = 1 + 0.045 * p;
  b.save(); b.globalCompositeOperation = 'source-atop';
  for (const tr of L.trees) {
    if (tr.shrub) continue;
    const m = tr.s * tr.sc, x = tr.x - PAN * L.par * p + (tr.ccx - TB.x) * m, y = tr.base + (tr.ccy + 40 - TB.y) * m, R = tr.cr * m * 0.95;
    const sx = (x - W * 0.5) * Z + W * 0.5, sy = (y - H * 0.58) * Z + H * 0.58, SR = R * Z;
    const cg = b.createRadialGradient(sx, sy, 0, sx, sy, SR);
    cg.addColorStop(0, `rgba(22,40,74,${z * a})`); cg.addColorStop(0.6, `rgba(28,52,80,${z * a * 0.6})`); cg.addColorStop(1, 'rgba(28,52,80,0)');
    b.fillStyle = cg; b.fillRect(sx - SR, sy - SR, SR * 2, SR * 2);
  }
  b.restore();
}
// rim light: the edge of the silhouette that faces the sun (trees left of the sun catch it on their right side, trees
// right of it on their left), warm golden-green, screened on after the layer
let PENDING_RIM: [HTMLCanvasElement, number] | null = null;
function rimLight(_g: C2, B: HTMLCanvasElement, d: number, a: number, p: number) {
  const Rc = buf(1), rk = Rc.getContext('2d')!, sunX = SUN.x - PAN * 0.03 * p;
  rk.drawImage(B, 0, 0);
  rk.globalCompositeOperation = 'destination-out';
  rk.save(); rk.beginPath(); rk.rect(0, 0, sunX, H); rk.clip(); rk.drawImage(B, -d, d * 0.6); rk.restore();
  rk.save(); rk.beginPath(); rk.rect(sunX, 0, W - sunX, H); rk.clip(); rk.drawImage(B, d, d * 0.6); rk.restore();
  rk.globalCompositeOperation = 'source-in'; rk.fillStyle = 'rgb(214,232,120)'; rk.fillRect(0, 0, W, H);
  const T = buf(2), tk = T.getContext('2d')!; tk.filter = 'blur(0.7px)'; tk.drawImage(Rc, 0, 0); tk.filter = 'none';
  tk.globalCompositeOperation = 'destination-in'; tk.drawImage(B, 0, 0);
  PENDING_RIM = [T, a];
}
// ---- post: foreground depth of field, warm halation, film grain ----
let GRAIN: HTMLCanvasElement | null = null, HAL: HTMLCanvasElement | null = null;
function postPass(g: C2, out: HTMLCanvasElement, t: number) {
  // the bottom ~14% (nearest grass and flowers) goes soft
  const T = buf(2), tk = T.getContext('2d')!;
  tk.filter = 'blur(2.6px)'; tk.drawImage(out, 0, 0); tk.filter = 'none';
  tk.globalCompositeOperation = 'destination-in';
  const dg = tk.createLinearGradient(0, H * 0.83, 0, H * 0.96); dg.addColorStop(0, 'rgba(0,0,0,0)'); dg.addColorStop(1, 'rgba(0,0,0,1)');
  tk.fillStyle = dg; tk.fillRect(0, 0, W, H);
  g.drawImage(T, 0, 0);
  // halation: the brightest parts (sun, cloud rims, lit leaf edges) glow warm
  if (!HAL) HAL = mk(256, 144);
  const hk = HAL.getContext('2d')!; hk.globalCompositeOperation = 'source-over'; hk.clearRect(0, 0, 256, 144);
  hk.filter = 'brightness(0.95) contrast(4.5) saturate(0.6) blur(5px)'; hk.drawImage(out, 0, 0, 256, 144); hk.filter = 'none';
  hk.globalCompositeOperation = 'multiply'; hk.fillStyle = 'rgb(255,196,120)'; hk.fillRect(0, 0, 256, 144);
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.1; g.drawImage(HAL, 0, 0, W, H); g.restore();
  // grain: a fixed noise field, shifted every frame (on 12s, like film), very faint
  if (!GRAIN) {
    GRAIN = mk(W + 64, H + 64); const gk = GRAIN.getContext('2d')!, id = gk.createImageData(GRAIN.width, GRAIN.height), r = rng(2468);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (r() + r() + r() - 1.5) * 90; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    gk.putImageData(id, 0, 0);
  }
  const fr = Math.floor(t * 12), ox = -((fr * 37) % 64), oy = -((fr * 23) % 64);
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.07; g.drawImage(GRAIN, ox, oy); g.restore();
}
export function composite(out: HTMLCanvasElement, S: Scene, p: number, t: number) {
  const g = out.getContext('2d')!;
  PAL = S.pal; const D = PAL.deep;
  g.clearRect(0, 0, W, H);
  const M = S.set;
  // a very slow push-in on top of the pan
  g.save();
  if (M) { const z = 1 + 0.045 * p; g.translate(W * 0.5, H * 0.58); g.scale(z, z); g.translate(-W * 0.5, -H * 0.58); }
  g.drawImage(S.sky, -PAN * 0.03 * p, 0);
  if (!D) g.drawImage(S.clouds, -40 + t * 8 - PAN * 0.05 * p, 0);   // clouds drift downwind
  if (M) g.drawImage(M.hills, -PAN * 0.05 * p, 0);
  const canopyAt = (i: number, par: number, amp: number) => {
    drawWarped(g, S.canopy![i], -PAN * par * p - 40, -8, 1, 1, amp, t, 1.7 + i, () => 0);
  };
  for (const l of S.statics) g.drawImage(l.c, -PAN * l.par * p, 0);
  if (M) drawPoles(g, p, t, (x) => wind(x, t));
  // middle distance
  g.drawImage(S.mid.back, -PAN * 0.36 * p, 0);
  if (M) layerBuf(g, (b) => drawTrees(b, S.mid.trees, t, p), (B) => lightWrap(B, 0.55));
  else drawTrees(g, S.mid.trees, t, p);
  drawTrees(g, S.mid.bushes, t, p);
  g.drawImage(S.mid.front, -PAN * 0.36 * p, 0);
  if (M) { drawTreeShadows(g, S.mid.trees, M.tsh, t, p, 0.45); drawPath(g, p, 0, 576); drawFence(g, p, 0, 576, t, (x) => wind(x, t)); }
  drawBlades(g, S.mid.blades, t, p);
  flyingLeaves(g, t, p, 'far');
  // near
  g.drawImage(S.near.back, -PAN * 0.62 * p, 0);
  if (M) layerBuf(g, (b) => drawTrees(b, S.near.trees, t, p), (B) => { coreShade(B, S.near.trees, 0.62, p, 0.2); rimLight(g, B, 1.6, 0.55, p); });
  else drawTrees(g, S.near.trees, t, p);
  drawTrees(g, S.near.bushes, t, p);
  g.drawImage(S.near.front, -PAN * 0.62 * p, 0);
  if (M) { drawPath(g, p, 576, 999); drawTreeShadows(g, S.near.trees, M.tsh, t, p, 0.6); drawFence(g, p, 576, 999, t, (x) => wind(x, t)); }
  if (D) canopyAt(0, 0.75, 5);
  // sun shafts through the air, breathing slowly
  g.save(); g.globalCompositeOperation = 'screen';
  // the rays breathe and shimmer as cloud edges pass the sun
  const k = 0.5 + 0.5 * Math.sin(t * 0.8), shim = 0.82 + 0.18 * noise1(t * 1.3), sxo = -PAN * 0.05 * p + 7 * Math.sin(t * 0.33);
  g.globalAlpha = (0.55 + 0.25 * k) * shim; g.drawImage(S.shafts[0], sxo, 0);
  g.globalAlpha = (0.55 + 0.25 * (1 - k)) * shim; g.drawImage(S.shafts[1], sxo, 0);
  g.restore();
  if (D) motes(g, t, p); else motes(g, t, p, 46, 0.7);   // sparse bright dust drifting in the beams
  drawBlades(g, S.near.blades, t, p);
  if (M) layerBuf(g, (b) => drawTrees(b, S.hero, t, p), (B) => { coreShade(B, S.hero, 1.0, p, 0.3); rimLight(g, B, 2.4, 0.65, p); });
  else drawTrees(g, S.hero, t, p);
  if (D) canopyAt(1, 1.25, 9);
  flyingLeaves(g, t, p, 'near');
  if (M) drawCloudShadows(g, M.csh, p, t);
  // foreground grass, out of focus
  if (!FGC) { FGC = document.createElement('canvas'); FGC.width = W; FGC.height = H; }
  const fg = FGC.getContext('2d')!; fg.clearRect(0, 0, W, H); drawBlades(fg, S.fg, t, p);
  g.save(); g.filter = 'blur(3.5px)'; g.drawImage(FGC, 0, 0); g.restore();
  flyingLeaves(g, t, p, 'hero');
  g.restore();
  // sun glow bleeding over the tree edges (backlight)
  g.save(); g.globalCompositeOperation = 'screen';
  const sx = SUN.x - PAN * 0.03 * p, sg = g.createRadialGradient(sx, SUN.y, 0, sx, SUN.y, 360);
  sg.addColorStop(0, `rgba(255,244,205,${D ? 0.6 : 0.4})`); sg.addColorStop(1, 'rgba(255,244,205,0)');
  g.fillStyle = sg; g.fillRect(0, 0, W, H); g.restore();
  // bloom: bright parts, small and blurred, screened back on
  if (!BLM) { BLM = document.createElement('canvas'); BLM.width = 320; BLM.height = 180; }
  const bg = BLM.getContext('2d')!; bg.clearRect(0, 0, 320, 180); bg.filter = 'brightness(1.05) contrast(2.2) blur(5px)'; bg.drawImage(out, 0, 0, 320, 180); bg.filter = 'none';
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = D ? 0.3 : 0.22; g.drawImage(BLM, 0, 0, W, H); g.restore();
  if (D) {
    // deep forest: shade pooling low and on the right (away from the gap), cool in the darks
    g.save(); g.globalCompositeOperation = 'multiply';
    const dk = g.createRadialGradient(SUN.x - PAN * 0.03 * p, 160, 120, SUN.x, 300, 1100);
    dk.addColorStop(0, 'rgb(255,255,255)'); dk.addColorStop(1, 'rgb(120,140,150)');
    g.fillStyle = dk; g.fillRect(0, 0, W, H);
    const lo = g.createLinearGradient(0, 470, 0, H);
    lo.addColorStop(0, 'rgb(255,255,255)'); lo.addColorStop(1, 'rgb(130,150,145)');
    g.fillStyle = lo; g.fillRect(0, 470, W, H - 470); g.restore();
  }
  if (M) {
    // warm vs cool: lift the darks toward indigo/teal, warm the lights toward gold
    g.save();
    g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(22,38,78,0.18)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,214,140,0.22)'; g.fillRect(0, 0, W, H);
    g.restore();
  }
  if (M) postPass(g, out, t);
  // grade: warm light from the sun side, cooler shade toward the lower right, vignette
  const lt = g.createLinearGradient(0, 0, W, H);
  lt.addColorStop(0, 'rgba(255,226,160,0.10)'); lt.addColorStop(1, 'rgba(40,70,110,0.10)');
  g.fillStyle = lt; g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H * 0.5, H * 0.42, W / 2, H * 0.5, H * 1.05);
  v.addColorStop(0, 'rgba(15,30,30,0)'); v.addColorStop(1, `rgba(8,20,18,${D ? 0.55 : 0.32})`);
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}
