// Windy Hillside Overlook: 1920 x 1080, 24 s, every tree species of the anime tree engine.
// Horizon 36% up from the bottom; sun upper left (warm rim light, cool teal / indigo shade, god rays, halation);
// a sloped meadow with a diagonal path from the bottom left toward hazy hills; four depth layers:
//   L1 foreground (scale ~1.22, parallax 1.2): oak + shrub far left, spread + shrub far right (cropped by the frame)
//   L2 (0.85-0.95, parallax 0.6): lean, birch, poplar, linden on the left (x 18-36%)
//   L3 (0.9-1.0, parallax 0.6): rust + autumn as the focal grove (x 60-82%), gold behind, dry shrubs along the path
//   L4 (0.40-0.55, parallax 0.15): a ridge of pine, fir, teal, faded clumps in blue haze; centre corridor kept open
// The arc: 0-4 s calm + push-in; 4-12 s gust wave L->R with torn leaves; 12-19 s truck right while a cloud shadow
// crosses; 19-24 s settle, dust motes in the light. Frames are pure functions of t.
import {W, H, HOR, wind, windInt, noise1, ripple, rippleEnv} from './wind';
import {plant, drawTree, contactShadow, clearBases, HTree, Look, REF} from './trees';
import {makeBlades, drawBlades, Blade, rng} from './grass';
import {cloudDeck} from './clouds';
import {attachHero} from './hero';
import {buildTree} from '../tree/paintTree2';
import {SPECIES} from '../tree/species';

type C2 = CanvasRenderingContext2D;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sstep = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

export const PAN = 560;                                    // truck distance (px at parallax 1): long enough to reveal the right grove
export const SUN = {x: 330, y: 150};
export const SEC = 24;

// camera: slow push-in over the calm opening, truck right 12-19 s
export function camera(t: number) {
  return {p: sstep(12, 19, t), z: 1 + 0.032 * sstep(0, 4.5, t) + 0.012 * t / SEC};
}

// ---------- the ground plane ----------
const brow = (x: number) => HOR + 12 - 26 * (x / W) + 7 * Math.sin(x * 0.0041 + 1.3) + 3 * Math.sin(x * 0.013);
// parallax of a ground row: 0.15 at the horizon, 0.6 at the L2/L3 bases, 1.25 at the bottom edge
export const parY = (y: number) => y < 790 ? 0.15 + 0.45 * clamp((y - HOR) / (790 - HOR)) : 0.6 + 0.65 * clamp((y - 790) / (H - 790));
// the path: from the bottom left up to the brow near the centre corridor
const PY0 = HOR + 8;
const pf = (y: number) => clamp((y - PY0) / (H + 40 - PY0));
export const pathX = (y: number) => 905 - 640 * Math.pow(pf(y), 1.2) + 26 * Math.sin(pf(y) * 5.2);
export const pathHW = (y: number) => 2.5 + 118 * Math.pow(pf(y), 1.55);
const onPath = (x: number, y: number, r: number) => y > PY0 && Math.abs(x - pathX(y)) < pathHW(y) * (0.78 + 0.42 * r);

function groundCanvas() {
  const w = W + PAN * 1.3 + 80, c = mk(w, H), g = c.getContext('2d')!, r = rng(808);
  const edge = (x: number) => brow(x);
  const shape = () => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= w; x += 8) g.lineTo(x, edge(x)); g.lineTo(w, H); g.closePath(); };
  const gr = g.createLinearGradient(0, HOR - 30, 0, H);
  gr.addColorStop(0, '#a9cf6e'); gr.addColorStop(0.18, '#8cc25a'); gr.addColorStop(0.5, '#69a446'); gr.addColorStop(1, '#3d7534');
  g.fillStyle = gr; shape(); g.fill();
  g.save(); shape(); g.clip();
  // the brow catches the haze
  const hz = g.createLinearGradient(0, HOR - 20, 0, HOR + 70); hz.addColorStop(0, 'rgba(206,228,224,0.55)'); hz.addColorStop(1, 'rgba(206,228,224,0)');
  g.fillStyle = hz; g.fillRect(0, 0, w, H);
  // soft light and shade swells across the slope
  g.filter = 'blur(14px)';
  for (let i = 0; i < 70; i++) {
    const y = HOR + Math.pow(r(), 1.3) * (H - HOR), k = 0.3 + (y - HOR) / (H - HOR), x = r() * w, rx = (90 + r() * 260) * k, ry = rx * (0.1 + r() * 0.08);
    g.fillStyle = r() < 0.55 ? 'rgba(30,70,60,0.22)' : 'rgba(214,238,140,0.2)';
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  }
  // warm sun pool on the near slope, left of the path
  g.globalCompositeOperation = 'screen';
  const pg = g.createRadialGradient(0, 0, 0, 0, 0, 420); pg.addColorStop(0, 'rgba(255,232,150,0.5)'); pg.addColorStop(1, 'rgba(255,232,150,0)');
  g.save(); g.translate(640, 830); g.scale(1.9, 0.36); g.fillStyle = pg; g.fillRect(-420, -420, 840, 840); g.restore();
  // the knoll the hero tree stands on: a lit swell with a cool shoulder below it
  const kn = g.createRadialGradient(0, 0, 0, 0, 0, 300); kn.addColorStop(0, 'rgba(236,248,170,0.34)'); kn.addColorStop(1, 'rgba(236,248,170,0)');
  g.save(); g.translate(0.42 * W - 40, 738); g.scale(1.25, 0.16); g.fillStyle = kn; g.fillRect(-300, -300, 600, 600); g.restore();
  g.globalCompositeOperation = 'source-over'; g.filter = 'none';
  // the path: dusty, warm, two worn ruts, a lit left verge and a darker right one
  const pathPoly = (k: number) => {
    g.beginPath();
    for (let y = PY0; y <= H + 40; y += 4) g.lineTo(pathX(y) - pathHW(y) * k, y);
    for (let y = H + 40; y >= PY0; y -= 4) g.lineTo(pathX(y) + pathHW(y) * k, y);
    g.closePath();
  };
  g.filter = 'blur(1.2px)';
  g.fillStyle = '#b8a77a'; pathPoly(1.08); g.fill();
  const pc = g.createLinearGradient(0, PY0, 0, H); pc.addColorStop(0, '#e2d6b0'); pc.addColorStop(0.5, '#d4c294'); pc.addColorStop(1, '#bfa877');
  g.fillStyle = pc; pathPoly(0.92); g.fill();
  g.filter = 'blur(2.5px)';
  for (const off of [-0.42, 0.38]) {
    g.strokeStyle = 'rgba(140,116,76,0.45)';
    g.beginPath(); for (let y = PY0 + 20; y <= H + 40; y += 6) { const hw = pathHW(y); g.lineWidth = Math.max(0.6, hw * 0.12); g.lineTo(pathX(y) + hw * off, y); } g.stroke();
  }
  g.filter = 'none';
  for (let i = 0; i < 700; i++) {                                   // grit and pebbles
    const y = PY0 + Math.pow(r(), 0.7) * (H - PY0), hw = pathHW(y), x = pathX(y) + (r() * 2 - 1) * hw * 0.85, s = 0.5 + hw * 0.02 * r();
    g.fillStyle = r() < 0.5 ? 'rgba(120,100,70,0.35)' : 'rgba(248,240,214,0.5)'; g.beginPath(); g.ellipse(x, y, s * 1.6, s, 0, 0, Math.PI * 2); g.fill();
  }
  // short grass strokes for texture
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const y = HOR + Math.pow(r(), 1.2) * (H - HOR), k = 0.25 + (y - HOR) / (H - HOR), x = r() * w;
    if (onPath(x, y, r())) continue;
    g.strokeStyle = `rgba(${r() < 0.5 ? '178,220,120' : '42,96,52'},${0.25 + r() * 0.3})`;
    g.lineWidth = (0.8 + r() * 1.8) * k; const len = (4 + r() * 10) * k, a = -1.4 + (r() - 0.5) * 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  g.restore();
  return c;
}

// ---------- sky, hills, ridge ----------
function skyCanvas() {
  const c = mk(W + 60, HOR + 40), g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, HOR);
  gr.addColorStop(0, '#1b5fbe'); gr.addColorStop(0.35, '#4c98dc'); gr.addColorStop(0.7, '#9fd3e6'); gr.addColorStop(0.9, '#cdeae2'); gr.addColorStop(1, '#e8f2dc');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'screen';
  for (const [rad, a] of [[520, 0.24], [220, 0.45], [80, 0.85]] as const) {
    const sg = g.createRadialGradient(SUN.x, SUN.y, 0, SUN.x, SUN.y, rad);
    sg.addColorStop(0, `rgba(255,244,210,${a})`); sg.addColorStop(1, 'rgba(255,244,210,0)');
    g.fillStyle = sg; g.fillRect(0, 0, c.width, c.height);
  }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fffdf2'; g.beginPath(); g.arc(SUN.x, SUN.y, 30, 0, Math.PI * 2); g.fill();
  return c;
}
function hillsCanvas() {
  const c = mk(W + 120, H), g = c.getContext('2d')!;
  const rows: [number, number, string, number][] = [[HOR - 92, 30, '#a7c3d6', 0.0021], [HOR - 58, 24, '#93b5c4', 0.0033], [HOR - 26, 18, '#86aeae', 0.0047]];
  rows.forEach(([y0, a, col, f], i) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= c.width; x += 6) g.lineTo(x, y0 - a * (0.6 * Math.sin(x * f + i * 2.1) + 0.4 * Math.sin(x * f * 2.7 + i)) - a * 0.4 * Math.sin(x * f * 0.4 + i * 5));
    g.lineTo(c.width, H); g.closePath(); g.fill();
    // sun side of each fold a little warmer
    const lg = g.createLinearGradient(0, y0 - a * 2, 0, y0 + 60); lg.addColorStop(0, 'rgba(236,240,214,0.28)'); lg.addColorStop(1, 'rgba(236,240,214,0)');
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = lg; g.fillRect(0, 0, c.width, H); g.restore();
  });
  return c;
}
const RIDGE = (x: number) => HOR - 4 - 10 * Math.sin(x * 0.0026 + 0.4) - 5 * Math.sin(x * 0.009);
function ridgeCanvas(front: boolean) {
  const c = mk(W + PAN * 0.15 + 120, H), g = c.getContext('2d')!, r = rng(front ? 71 : 70);
  const top = (x: number) => RIDGE(x) + (front ? 14 : 0);
  g.fillStyle = front ? '#7d9f86' : '#86a88f'; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= c.width; x += 6) g.lineTo(x, top(x));
  g.lineTo(c.width, H); g.closePath(); g.fill();
  // low scrub along the ridge line, hazy
  for (let i = 0; i < (front ? 260 : 140); i++) {
    const x = r() * c.width, y = top(x) + 2 + r() * (front ? 10 : 6), s = 3 + r() * (front ? 9 : 6);
    g.fillStyle = r() < 0.6 ? '#6c8f7c' : '#94b394'; g.beginPath(); g.ellipse(x, y, s * 1.6, s, 0, 0, Math.PI * 2); g.fill();
  }
  return c;
}

// ---------- light ----------
function raysCanvas(seed: number) {
  const c = mk(W + 100, H), g = c.getContext('2d')!, r = rng(seed);
  g.filter = 'blur(14px)';
  for (let i = 0; i < 7; i++) {
    const a = 0.32 + r() * 0.95, wd = 0.02 + r() * 0.045, len = 1900, inten = 0.16 + r() * 0.14;
    const lg = g.createLinearGradient(SUN.x, SUN.y, SUN.x + Math.cos(a) * 1200, SUN.y + Math.sin(a) * 1200);
    lg.addColorStop(0, 'rgba(255,240,190,0)'); lg.addColorStop(0.15, `rgba(255,240,190,${inten})`); lg.addColorStop(0.7, `rgba(255,236,170,${inten * 0.45})`); lg.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = lg; g.beginPath(); g.moveTo(SUN.x, SUN.y);
    g.lineTo(SUN.x + Math.cos(a - wd) * len, SUN.y + Math.sin(a - wd) * len); g.lineTo(SUN.x + Math.cos(a + wd) * len, SUN.y + Math.sin(a + wd) * len); g.closePath(); g.fill();
  }
  return c;
}

// ---------- scene ----------
type Layer = {trees: HTree[]};
export type Hill = {
  sky: HTMLCanvasElement; clouds: HTMLCanvasElement; hills: HTMLCanvasElement; ridge: [HTMLCanvasElement, HTMLCanvasElement]; ground: HTMLCanvasElement;
  L4: Layer; MD: Layer; L23: Layer; L1: Layer; rays: [HTMLCanvasElement, HTMLCanvasElement]; tsh: HTMLCanvasElement;
  back: Blade[]; tuftA: Blade[]; tuftB: Blade[]; tuftC: Blade[]; mid: Blade[]; ridgeBack: HTMLCanvasElement; frontA: Blade[]; frontB: Blade[]; fg: Blade[]; leaves: FLeaf[][];
};
// a leaf torn off a tree in the gusts, in that tree's colours
type FLeaf = {T: HTree; u: number; v: number; tr: number; col: string; s: number; fr: number; ph: number; vx: number; vy: number};

export function paintHillside(): Hill {
  const LOOK_NEAR: Look = {filter: 'brightness(0.84) saturate(1.08)', hz: 0, hzCol: '#cfe3e6', blur: 0};
  const LOOK_MID: Look = {filter: 'brightness(0.97)', hz: 0.08, hzCol: '#d3e8e6', blur: 0};
  const LOOK_FAR: Look = {filter: 'saturate(0.85) brightness(0.97)', hz: 0.5, hzCol: '#97bac8', blur: 0.45};
  // L4: a continuous, varied treeline along the whole ridge (pine, fir, teal, faded), blue-green in the haze:
  // a static back row (flat trees) and an animated front row, overlapping
  const r = rng(4242), L4: HTree[] = [], ids = ['pine', 'fir', 'teal', 'faded'];
  const ridgeBack = mk(W + PAN * 0.15 + 160, H), rb = ridgeBack.getContext('2d')!, flats = new Map<string, HTMLCanvasElement>();
  for (let x = -60; x < ridgeBack.width + 40; x += 18 + r() * 26) {
    const id = ids[(r() * 4) | 0], key = id + (1 + ((r() * 3) | 0));
    if (!flats.has(key)) flats.set(key, buildTree(+key.slice(-1), SPECIES[id]));
    const m = REF * (0.17 + r() * 0.09) * (id === 'pine' || id === 'fir' ? 0.85 : 1) / 818, base = RIDGE(x) + 2 + r() * 8;
    rb.drawImage(flats.get(key)!, x - 337 * m, base - 1066 * m, 720 * m, 1280 * m);
  }
  flats.clear();
  rb.globalCompositeOperation = 'source-atop'; rb.fillStyle = 'rgba(162,192,210,0.7)'; rb.fillRect(0, 0, ridgeBack.width, H);
  for (let x = -40; x < W + PAN * 0.15 + 40; x += 30 + r() * 34) {
    const id = ids[(r() * 4) | 0], corridor = x > 0.4 * W && x < 0.56 * W;
    const sc = (corridor ? 0.25 : 0.27 + r() * 0.11) * (id === 'pine' || id === 'fir' ? 0.82 : 1);
    L4.push(plant(id, 1 + ((r() * 3) | 0), x, RIDGE(x) + 8 + r() * 16, sc, 0.15, LOOK_FAR, 0.45));
  }
  L4.sort((a, b) => a.base - b.base); clearBases();
  // L2 + L3 (parallax 0.6), pushed out to the edges; the hero tree on the crest at 42%, standing on its ground row
  const HB = 735, hero = plant('hero', 4, 0.42 * W, HB, 1.2, parY(HB), LOOK_MID);
  attachHero(hero);
  const trees23: HTree[] = [
    plant('birch', 2, 0.075 * W, H * (1 - 0.30), 0.86, 0.6, LOOK_MID),
    plant('poplar', 1, 0.13 * W, H * (1 - 0.315), 0.93, 0.6, LOOK_MID),
    plant('linden', 3, 0.185 * W, H * (1 - 0.265), 0.85, 0.6, LOOK_MID),
    plant('linden', 1, 0.235 * W, H * (1 - 0.285), 0.8, 0.6, LOOK_MID),         // replaces the crooked lean
    // mid-right focal grove (64-92%): heavy oak + spread trunks paired with rust, gold, autumn
    plant('gold', 3, 0.735 * W, H * (1 - 0.31), 0.9, 0.6, LOOK_MID),
    plant('oak', 2, 0.69 * W, H * (1 - 0.295), 0.95, 0.6, LOOK_MID, 1, {girth: 1.9}),
    plant('rust', 1, 0.645 * W, H * (1 - 0.27), 0.92, 0.6, LOOK_MID),
    plant('spread', 3, 0.895 * W, H * (1 - 0.275), 0.98, 0.6, LOOK_MID, 1, {girth: 1.9}),
    plant('autumn', 1, 0.81 * W, H * (1 - 0.245), 1.0, 0.6, LOOK_MID),
    // the grove carries on past the right edge, met by the truck (end frame)
    plant('oak', 5, 1.02 * W, H * (1 - 0.285), 0.96, 0.6, LOOK_MID, 1, {girth: 1.9}),
    plant('autumn', 3, 1.1 * W, H * (1 - 0.3), 0.9, 0.6, LOOK_MID),
    plant('linden', 2, 1.16 * W, H * (1 - 0.26), 0.94, 0.6, LOOK_MID, 1, {girth: 1.35}),
  ];
  // shrubs tucked round the trunks (breaks the bare vertical lines) and the hero's roots, dry scrub along the path
  const tuck: HTree[] = [];
  trees23.forEach((T, i) => {
    tuck.push(plant(i % 2 ? 'shrubDry' : 'shrub', 1 + (i % 3), T.x + (i % 2 ? 38 : -44), T.base + 5, 0.36 + 0.1 * ((i * 7) % 3) / 2, 0.6, LOOK_MID));
    if (i % 3 === 0) tuck.push(plant('shrubDry', 2, T.x + 70, T.base + 9, 0.3, 0.6, LOOK_MID));
  });
  tuck.push(plant('shrub', 1, hero.x - 150, HB + 8, 0.55, parY(HB + 8), LOOK_MID), plant('shrubDry', 3, hero.x - 58, HB + 12, 0.36, parY(HB + 12), LOOK_MID),
    plant('shrub', 3, hero.x + 190, HB + 10, 0.36, parY(HB + 10), LOOK_MID));
  const L23: HTree[] = [hero, ...trees23, ...tuck,
    plant('shrubDry', 1, pathX(800) + pathHW(800) + 46, 800, 0.55, 0.6, LOOK_MID),
    plant('shrubDry', 2, pathX(905) - pathHW(905) - 70, 905, 0.72, 0.6, LOOK_MID),
    plant('shrubDry', 3, pathX(860) + pathHW(860) + 150, 868, 0.62, 0.6, LOOK_MID),
  ].sort((a, b) => a.base - b.base);
  clearBases();
  const L1: HTree[] = [
    plant('oak', 6, 0.045 * W, H * (1 - 0.15), 1.23, 1.2, LOOK_NEAR),
    plant('shrub', 2, 0.135 * W, H * (1 - 0.13), 1.0, 1.2, LOOK_NEAR),
    // right foreground: the truck (x - 672 at the end) brings a big spread in to frame the end shot
    plant('shrub', 3, 0.985 * W, H * (1 - 0.11), 0.95, 1.2, LOOK_NEAR),
    plant('shrubDry', 2, 1.15 * W, H * (1 - 0.1), 0.85, 1.2, LOOK_NEAR),
    plant('spread', 2, 1.33 * W, H * (1 - 0.125), 1.2, 1.2, LOOK_NEAR, 1, {girth: 1.4}),
  ].sort((a, b) => a.base - b.base);
  clearBases();
  // MID-DEEP: between the hero knoll and the ridge, along the slope at 30-35% from the bottom, scale 0.6-0.75,
  // parallax ~0.35 (its own ground row), 18% sky haze. Clusters left-centre (25-36%), right-centre (54-72%) and a
  // far-right cluster up the crest (pines and firs further back); the path corridor (45-52%) stays open.
  const LOOK_MD: Look = {filter: 'saturate(0.9) brightness(0.98)', hz: 0.18, hzCol: '#cfe2e8', blur: 0.2};
  const md = (id: string, seed: number, xf: number, base: number, sc: number, girth?: number) =>
    plant(id, seed, xf * W, base, sc * 0.72, parY(base), LOOK_MD, 0.8, girth ? {girth: girth + 0.3} : undefined);  // 0.6-0.75 of the L2/L3 size
  const MDT: HTree[] = [
    md('faded', 1, 0.255, 714, 0.62, 1.3), md('oak', 3, 0.295, 724, 0.75, 1.5), md('linden', 4, 0.345, 716, 0.66, 1.35),
    md('gold', 1, 0.555, 722, 0.68, 1.4), md('oak', 4, 0.615, 728, 0.75, 1.5), md('faded', 3, 0.685, 715, 0.62, 1.3),
    md('pine', 2, 0.93, 703, 0.7), md('fir', 3, 0.99, 700, 0.66), md('pine', 1, 1.06, 705, 0.72),
    md('oak', 6, 0.96, 718, 0.75, 1.5), md('autumn', 2, 1.02, 724, 0.7, 1.35), md('linden', 3, 1.1, 716, 0.68, 1.35),
  ];
  const mdTuck: HTree[] = [];
  MDT.forEach((T, i) => {
    if (T.id === 'pine' || T.id === 'fir') return;
    mdTuck.push(md(i % 2 ? 'shrubDry' : 'shrub', 1 + (i % 3), T.x / W + (i % 2 ? 0.016 : -0.018), T.base + 4, 0.3 + 0.05 * (i % 3)));
    if (i % 2 === 0) mdTuck.push(md('shrubDry', 2 + (i % 2), T.x / W + 0.03, T.base + 6, 0.24));
  });
  // dense undergrowth along the far-right crest
  for (let i = 0; i < 7; i++) mdTuck.push(md(i % 3 ? 'shrub' : 'shrubDry', 1 + (i % 3), 0.92 + i * 0.035, 726 + (i % 3) * 3, 0.3 + 0.06 * (i % 2)));
  const MD: HTree[] = [...MDT, ...mdTuck].sort((a, b) => a.base - b.base);
  clearBases();

  // torn leaves: released through the gust wave (4-12 s), a few stragglers later
  const lr = rng(5150), leavesFor = (Ts: HTree[]) => {
    const out: FLeaf[] = [];
    for (const T of Ts) {
      if (T.flat) continue;
      const n = Math.round(6 + 16 * T.m);
      for (let i = 0; i < n; i++) {
        const tr = lr() < 0.85 ? 4.2 + lr() * 7.8 : 12 + lr() * 8;
        const a = lr() * 6.283, d = Math.sqrt(lr());
        out.push({T, u: T.ccx + Math.cos(a) * d * T.cr * 0.8, v: T.ccy + Math.sin(a) * d * T.ry * 0.6, tr, col: T.cols2[(lr() * T.cols2.length) | 0],
          s: (6 + lr() * 4) * T.m * 1.15, fr: 1.6 + lr() * 2.4, ph: lr() * 6.28, vx: (300 + lr() * 220) * (T.m / 0.6), vy: (18 + lr() * 34) * (T.m / 0.6)});
      }
    }
    return out;
  };
  const skip = (x: number, y: number, q: number) => onPath(x, y, q);
  const gw = W + PAN * 1.5 + 160, nk = gw / 2470;     // blade counts scale with the band width
  return {
    sky: skyCanvas(),
    clouds: cloudDeck(W + 1000, HOR + 40, [
      [900, HOR - 62, 1.35, 0.05, 0.85],             // left shoulder (behind the hero's crown)
      [2060, HOR - 55, 1.6, 0.04, 1.0],              // right shoulder
      [1400, HOR - 40, 2.45, 0.02, 1.35],            // the tower, over the open path corridor
    ], SUN, 900),
    hills: hillsCanvas(), ridge: [ridgeCanvas(false), ridgeCanvas(true)], ridgeBack, ground: groundCanvas(),
    L4: {trees: L4}, MD: {trees: MD}, L23: {trees: L23}, L1: {trees: L1},
    rays: [raysCanvas(55), raysCanvas(56)], tsh: poolShadowTex(),
    back: makeBlades({seed: 21, w: gw, y0: HOR + 6, y1: 800, n: Math.round(1600 * nk), size0: 5, size1: 14, par: parY, hz: 0.2, skip}),
    // midground tufts climbing the slope to the crest, smaller with distance (no flat green gradient)
    tuftA: makeBlades({seed: 26, w: gw, y0: HOR - 2, y1: 735, n: Math.round(2600 * nk), size0: 3, size1: 6, par: parY, hz: 0.24, skip, clumps: 300}),
    tuftB: makeBlades({seed: 27, w: gw, y0: 735, y1: 772, n: Math.round(2600 * nk), size0: 5, size1: 10, par: parY, hz: 0.16, skip, clumps: 240}),
    tuftC: makeBlades({seed: 28, w: gw, y0: 772, y1: 806, n: Math.round(2200 * nk), size0: 9, size1: 16, par: parY, hz: 0.1, skip, clumps: 170}),
    mid: makeBlades({seed: 22, w: gw, y0: 796, y1: 930, n: Math.round(3400 * nk), size0: 14, size1: 30, par: parY, hz: 0.05, skip}),
    frontA: makeBlades({seed: 23, w: gw, y0: 926, y1: 952, n: Math.round(900 * nk), size0: 30, size1: 36, par: parY, hz: 0, skip}),
    frontB: makeBlades({seed: 24, w: gw, y0: 952, y1: H + 4, n: Math.round(2600 * nk), size0: 36, size1: 74, par: parY, hz: 0, skip}),
    fg: makeBlades({seed: 25, w: gw, y0: H - 10, y1: H + 30, n: Math.round(240 * nk), size0: 120, size1: 230, par: () => 1.4, hz: 0, plain: true, skip}),
    leaves: [leavesFor(L23), leavesFor(L1)],
  };
}

// ---------- per frame ----------
function drawLeaves(g: C2, Ls: FLeaf[], t: number, p: number, blurQ: number) {
  for (const L of Ls) {
    if (t < L.tr) continue;
    const T = L.T, x0 = T.x + (L.u - 337) * T.m, y0 = T.base + (L.v - 1066) * T.m;
    const at = (tt: number): [number, number] => {
      const d = Math.max(0, tt - L.tr), carry = L.vx * (windInt(tt) - windInt(L.tr));
      return [x0 + carry + 14 * T.m * Math.sin(tt * L.fr * 0.7 + L.ph) - PAN * T.par * p, y0 + L.vy * d + 18 * T.m * Math.sin(tt * L.fr * 0.9 + L.ph) * Math.min(1, d)];
    };
    const [xa, ya] = at(t);
    if (xa < -60 || xa > W + 60 || ya > H + 40) continue;
    const draw = (tt: number, alpha: number) => {
      const [x, y] = at(tt), flip = Math.cos(tt * L.fr * 1.5 + L.ph), s = L.s;
      g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(tt * L.fr * 0.8 + L.ph); g.scale(1, Math.max(0.12, Math.abs(flip)));
      g.fillStyle = L.col; if (flip < 0) g.filter = 'brightness(0.78)';
      g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * 0.2, -s * 0.8, s, 0); g.quadraticCurveTo(-s * 0.2, s * 0.7, -s, 0); g.fill();
      g.restore();
    };
    // shutter streak: the leaf a moment ago, fading behind it
    for (let q = blurQ; q >= 1; q--) {
      const tb = t - q * 0.012; if (tb < L.tr) continue;
      const [xb, yb] = at(tb); if (Math.hypot(xa - xb, ya - yb) < 1.5) continue;
      draw(tb, 0.17 * (blurQ + 1 - q) / blurQ);
    }
    draw(t, 1);
  }
}
function motes(g: C2, t: number, p: number, k: number) {
  if (k <= 0.01) return;
  const r = rng(404);
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = k;
  for (let i = 0; i < 70; i++) {
    const a = 0.35 + r() * 0.9, d = 200 + r() * 900, ph = r() * 6.28, sz = 0.8 + Math.pow(r(), 2) * 2.6, dep = 0.3 + r() * 0.7;
    let x = SUN.x + Math.cos(a) * d + 18 * Math.sin(t * 0.3 + ph) + t * 6 * dep - PAN * p * dep * 0.6;
    const y = SUN.y + Math.sin(a) * d + 12 * Math.sin(t * 0.45 + ph * 1.3) - t * 2.5 * dep;
    x = ((x % (W + 100)) + W + 100) % (W + 100) - 50;
    const al = (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 1.4 + ph * 3))) * Math.max(0.2, 1 - d / 1200);
    g.fillStyle = `rgba(255,242,200,${al * 0.18})`; g.beginPath(); g.arc(x, y, sz * 3, 0, 6.283); g.fill();
    g.fillStyle = `rgba(255,246,214,${al * 0.85})`; g.beginPath(); g.arc(x, y, sz, 0, 6.283); g.fill();
  }
  g.restore();
}

// layer buffers (full frame), drawn with the camera transform, treated, laid on
const BUF: HTMLCanvasElement[] = [];
const buf = (i: number) => { while (BUF.length <= i) BUF.push(mk(W, H)); const c = BUF[i], k = c.getContext('2d')!; k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.globalAlpha = 1; k.filter = 'none'; k.clearRect(0, 0, W, H); return c; };
function layer(g: C2, draw: (b: C2) => void, treat: (B: HTMLCanvasElement) => HTMLCanvasElement | null) {
  const B = buf(0), b = B.getContext('2d')!;
  b.setTransform(g.getTransform()); draw(b); b.setTransform(1, 0, 0, 1, 0, 0);
  const rim = treat(B);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(B, 0, 0);
  if (rim) { g.globalCompositeOperation = 'screen'; g.drawImage(rim, 0, 0); }
  g.restore();
}
// sky colour bleeding into the edges of hazy trees
function lightWrap(B: HTMLCanvasElement, col: string, amt: number, soft: number) {
  const E = buf(1), e = E.getContext('2d')!;
  e.drawImage(B, 0, 0); e.globalCompositeOperation = 'source-in'; e.fillStyle = col; e.fillRect(0, 0, W, H);
  e.globalCompositeOperation = 'destination-out'; e.filter = 'blur(4px)'; e.drawImage(B, 0, 0); e.filter = 'none';
  const b = B.getContext('2d')!; b.save(); b.globalCompositeOperation = 'source-atop'; b.globalAlpha = amt; b.drawImage(E, 0, 0); b.restore();
  if (soft > 0) { const T = buf(2), tk = T.getContext('2d')!; tk.filter = `blur(${soft}px)`; tk.drawImage(B, 0, 0); tk.filter = 'none'; b.clearRect(0, 0, W, H); b.drawImage(T, 0, 0); }
}
// crown cores toward cool teal-indigo
function coreShade(B: HTMLCanvasElement, Ts: HTree[], g: C2, p: number, a: number) {
  const b = B.getContext('2d')!; b.save(); b.setTransform(g.getTransform()); b.globalCompositeOperation = 'source-atop';
  for (const T of Ts) {
    if (T.flat) continue;
    const x = T.x - PAN * T.par * p + (T.ccx - 337) * T.m, y = T.base + (T.ccy + 40 - 1066) * T.m, R = T.cr * T.m * 0.95;
    const cg = b.createRadialGradient(x, y, 0, x, y, R);
    cg.addColorStop(0, `rgba(20,38,76,${a})`); cg.addColorStop(0.6, `rgba(26,50,82,${a * 0.6})`); cg.addColorStop(1, 'rgba(26,50,82,0)');
    b.fillStyle = cg; b.fillRect(x - R, y - R, R * 2, R * 2);
  }
  b.restore();
}
// thin warm rim on the sun-facing edge (sun is upper left: left and top edges of trees right of it)
function rimLight(B: HTMLCanvasElement, d: number, a: number, sunX: number) {
  const Rc = buf(1), rk = Rc.getContext('2d')!;
  rk.drawImage(B, 0, 0);
  rk.globalCompositeOperation = 'destination-out';
  rk.save(); rk.beginPath(); rk.rect(0, 0, sunX, H); rk.clip(); rk.drawImage(B, -d, d * 0.7); rk.restore();
  rk.save(); rk.beginPath(); rk.rect(sunX, 0, W - sunX, H); rk.clip(); rk.drawImage(B, d, d * 0.7); rk.restore();
  rk.globalCompositeOperation = 'source-in'; rk.fillStyle = 'rgb(232,226,130)'; rk.fillRect(0, 0, W, H);
  const T = buf(2), tk = T.getContext('2d')!; tk.filter = 'blur(0.8px)'; tk.drawImage(Rc, 0, 0); tk.filter = 'none';
  tk.globalCompositeOperation = 'destination-in'; tk.drawImage(B, 0, 0);
  tk.globalCompositeOperation = 'source-over';
  const O = buf(3), ok = O.getContext('2d')!; ok.globalAlpha = a; ok.drawImage(T, 0, 0);
  return O;
}
function softenBuf(B: HTMLCanvasElement, px: number) {
  const T = buf(2), tk = T.getContext('2d')!; tk.filter = `blur(${px}px)`; tk.drawImage(B, 0, 0); tk.filter = 'none';
  const b = B.getContext('2d')!; b.clearRect(0, 0, W, H); b.drawImage(T, 0, 0);
}

// ---------- shadows, ripples, cloud band ----------
// one elongated, dappled pool texture: leaf-shaped dark blobs inside a long soft ellipse, light holes punched through
function poolShadowTex() {
  const c = mk(720, 150), g = c.getContext('2d')!, r = rng(4041);
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()), x = 360 + Math.cos(a) * d * 330, y = 75 + Math.sin(a) * d * 58 * (1 - 0.45 * Math.max(0, (x - 360) / 330));
    g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.35})`; g.beginPath(); g.ellipse(x, y, 10 + r() * 22, 4 + r() * 8, (r() - 0.5) * 0.5, 0, Math.PI * 2); g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 110; i++) { const x = 60 + r() * 600, y = 25 + r() * 100; g.fillStyle = `rgba(0,0,0,${0.5 + r() * 0.5})`; g.beginPath(); g.ellipse(x, y, 3 + r() * 9, 2 + r() * 4, 0, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(50,82,110)'; g.fillRect(0, 0, c.width, c.height);
  const o = mk(c.width, c.height), og = o.getContext('2d')!; og.filter = 'blur(4px)'; og.drawImage(c, 0, 0);
  return o;
}
// all the pools of one layer painted together first, then laid on once: they merge instead of stacking darker
function shadowPools(g: C2, Ts: HTree[], tex: HTMLCanvasElement, t: number, p: number, alpha: number) {
  const B = buf(4), b = B.getContext('2d')!; b.setTransform(g.getTransform());
  for (const T of Ts) {
    const x = T.x - PAN * T.par * p; if (x < -900 || x > W + 900) continue;
    const R = T.cr * T.m * (T.flat ? 0.7 : T.cls === 'hero' ? 1.25 : 1), G = wind(x, t);
    b.save(); b.translate(x - R * 0.35 + R * 0.03 * noise1(t * 0.7 + T.ph) + G * R * 0.03, T.base + 2); b.rotate(0.2);
    b.globalAlpha = 0.9; b.drawImage(tex, 0, -R * 0.2, R * 2.7, R * 0.46);
    b.restore();
  }
  b.setTransform(1, 0, 0, 1, 0, 0);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.globalAlpha = alpha; g.drawImage(B, 0, 0); g.restore();
}
// gust ripple bands: lighter streaks of blades bent flat, a darker trough behind, sweeping L->R up the slope
function drawRipples(g: C2, t: number) {
  const e = rippleEnv(t); if (e <= 0) return;
  g.save(); g.globalCompositeOperation = 'soft-light';
  for (let y = HOR; y < H; y += 8) {
    const k = (y - HOR) / (H - HOR), A = e * (0.16 + 0.2 * k);
    const gr = g.createLinearGradient(-200, 0, W + 200, 0);
    for (let i = 0; i <= 24; i++) {
      const x = -200 + i * (W + 400) / 24, v = ripple(x, y, t, HOR);
      gr.addColorStop(i / 24, v >= 0 ? `rgba(255,250,205,${Math.min(1, v) * A})` : `rgba(20,50,40,${Math.min(1, -v) * A * 1.3})`);
    }
    g.fillStyle = gr; g.fillRect(-200, y, W + 400, 9);
  }
  g.restore();
}
// the cloud shadow band (12.9-17.5 s): position and strength
function bandAt(t: number) {
  const u = clamp((t - 12.9) / 4.6); if (u <= 0 || u >= 1) return null;
  const e = u * u * (3 - 2 * u) * 0.3 + u * 0.7;
  return {cx: -1150 + e * (W + 2300), a: Math.min(1, u * 7, (1 - u) * 7)};
}
// painted in screen space: a long, feathered band tilted like the cloud's edge, with a ragged second lobe
function paintBand(k: C2, b: {cx: number; a: number}) {
  k.setTransform(1, 0, 0, 1, 0, 0);
  for (const [dx, wd, al, rot] of [[0, 820, 0.52, 0.42], [-180, 520, 0.22, 0.5], [230, 420, 0.18, 0.36]] as const) {
    k.save(); k.translate(b.cx + dx, H * 0.6); k.rotate(rot);
    const gr = k.createLinearGradient(-wd / 2, 0, wd / 2, 0);
    gr.addColorStop(0, 'rgba(84,100,148,0)'); gr.addColorStop(0.3, `rgba(84,100,148,${al * b.a})`); gr.addColorStop(0.68, `rgba(84,100,148,${al * b.a})`); gr.addColorStop(1, 'rgba(84,100,148,0)');
    k.fillStyle = gr; k.fillRect(-wd / 2, -1800, wd, 3600); k.restore();
  }
}
// split between the frame-wide pass (land, below) and the tree layers (above), with a soft 80 px hand-over so no
// seam shows: keepBelow cuts the top away, otherwise the bottom; the two halves always sum to one
function featherCut(k: C2, keepBelow: boolean) {
  k.save(); k.globalCompositeOperation = 'destination-out';
  const a = HOR - 120, b = HOR - 40, gr = k.createLinearGradient(0, a, 0, b);
  gr.addColorStop(0, `rgba(0,0,0,${keepBelow ? 1 : 0})`); gr.addColorStop(1, `rgba(0,0,0,${keepBelow ? 0 : 1})`);
  k.fillStyle = gr; k.fillRect(0, a, W, b - a);
  k.fillStyle = '#000'; if (keepBelow) k.fillRect(0, 0, W, a); else k.fillRect(0, b, W, H - b);
  k.restore();
}
// the band on a tree layer's own pixels above the meadow line (below it, the frame-wide pass covers it)
function bandOnLayer(B: HTMLCanvasElement, t: number) {
  const cb = bandAt(t); if (!cb) return;
  const T = buf(2), tk = T.getContext('2d')!; paintBand(tk, cb); featherCut(tk, false);
  tk.globalCompositeOperation = 'destination-in'; tk.drawImage(B, 0, 0);
  const b = B.getContext('2d')!; b.save(); b.globalCompositeOperation = 'multiply'; b.drawImage(T, 0, 0); b.restore();
}

let FG: HTMLCanvasElement | null = null, BLM: HTMLCanvasElement | null = null, HAL: HTMLCanvasElement | null = null, GRAIN: HTMLCanvasElement | null = null;
// teaching switches: only = draw one depth group alone on transparency (0 sky, 1 ridge, 2 meadow + mid-deep grove,
// 3 hero + groves, 4 foreground), and each finishing effect on or off. The film itself uses HILL_DEFAULT.
export type HillOpts = {only: number; rays: boolean; band: boolean; motes: boolean; post: boolean; grain: boolean; fakeDim?: boolean; tufts?: boolean};
export const HILL_DEFAULT: HillOpts = {only: -1, rays: true, band: true, motes: true, post: true, grain: true, tufts: true};
export function compositeHill(out: HTMLCanvasElement, S: Hill, t: number, O: HillOpts = HILL_DEFAULT) {
  const g = out.getContext('2d')!, on = (i: number) => O.only < 0 || O.only === i, solo = O.only >= 0;
  const {p, z} = camera(t);
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.save();
  g.translate(W * 0.5, H * 0.62); g.scale(z, z); g.translate(-W * 0.5, -H * 0.62);
  const sunX = (SUN.x - PAN * 0.03 * p - W * 0.5) * z + W * 0.5;
  // sky, clouds drifting downwind, hills
  if (on(0)) {
    g.drawImage(S.sky, -PAN * 0.03 * p, 0);
    g.drawImage(S.clouds, -380 + t * 9 - PAN * 0.05 * p, 0);
    g.drawImage(S.hills, -PAN * 0.08 * p, 0);
  }
  if (on(1)) {
  g.drawImage(S.ridge[0], -PAN * 0.15 * p, 0);
  g.drawImage(S.ridgeBack, -PAN * 0.15 * p, 0);
  // L4 ridge trees in blue haze
  layer(g, (b) => { for (const T of S.L4.trees) drawTree(b, T, t, p, PAN); }, (B) => { lightWrap(B, '#bcd4e2', 0.5, 0.45); return null; });
  g.drawImage(S.ridge[1], -PAN * 0.15 * p, 0);
  }
  if (on(2)) {
  // the meadow, row by row with its own parallax (a ground plane)
  for (let y = HOR - 40; y < H; y += 12) { const h = Math.min(13, H - y); g.drawImage(S.ground, 0, y, S.ground.width, h, -PAN * parY(y + 6) * p, y, S.ground.width, h); }
  drawBlades(g, S.back, t, p, PAN);
  if (O.tufts !== false) drawBlades(g, S.tuftA, t, p, PAN);
  // mid-deep grove: hazed, dappled pools under it, its own cloud-band pass
  shadowPools(g, S.MD.trees, S.tsh, t, p, 0.4);
  layer(g, (b) => { for (const T of S.MD.trees) drawTree(b, T, t, p, PAN); },
    (B) => { lightWrap(B, '#c8dde6', 0.42, 0.2); coreShade(B, S.MD.trees, g, p, 0.1); const rim = rimLight(B, 1.4, 0.4, sunX); if (O.band) bandOnLayer(B, t); return rim; });
  }
  if (on(3)) {
  // merged, dappled shadow pools stretching away from the sun (lower right)
  shadowPools(g, [...S.L23.trees], S.tsh, t, p, 0.55);
  // L2 + L3 and the hero tree
  layer(g, (b) => { for (const T of S.L23.trees) drawTree(b, T, t, p, PAN); },
    (B) => { lightWrap(B, '#d6ebee', 0.35, 0); coreShade(B, S.L23.trees, g, p, 0.16); const rim = rimLight(B, 2.0, 0.55, sunX); if (O.band) bandOnLayer(B, t); return rim; });
  if (O.tufts !== false) { drawBlades(g, S.tuftB, t, p, PAN); drawBlades(g, S.tuftC, t, p, PAN); }
  drawLeaves(g, S.leaves[0], t, p, 3);
  drawBlades(g, S.mid, t, p, PAN);
  drawRipples(g, t);
  // god rays, breathing
  if (O.rays && !solo) {
  g.save(); g.globalCompositeOperation = 'screen';
  const k = 0.5 + 0.5 * Math.sin(t * 0.7), shim = 0.84 + 0.16 * noise1(t * 1.1), rx = -PAN * 0.05 * p + 6 * Math.sin(t * 0.3);
  g.globalAlpha = (0.32 + 0.16 * k) * shim; g.drawImage(S.rays[0], rx, 0);
  g.globalAlpha = (0.32 + 0.16 * (1 - k)) * shim; g.drawImage(S.rays[1], rx, 0);
  g.restore();
  }
  drawBlades(g, S.frontA, t, p, PAN);
  }
  if (on(4)) {
  // L1: the big near trees, a touch soft (closest to the lens)
  shadowPools(g, S.L1.trees, S.tsh, t, p, 0.6);
  layer(g, (b) => { for (const T of S.L1.trees) drawTree(b, T, t, p, PAN); },
    (B) => { coreShade(B, S.L1.trees, g, p, 0.3); const rim = rimLight(B, 2.6, 0.6, sunX); softenBuf(B, 1.1); if (O.band) bandOnLayer(B, t); return rim; });
  drawBlades(g, S.frontB, t, p, PAN);
  drawLeaves(g, S.leaves[1], t, p, 4);
  // the cloud shadow: a soft diagonal band gliding left to right over the meadow (and the trees, in their layers)
  // the rejected first try (teaching film): the whole frame darkens while the cloud passes
  if (O.fakeDim && !solo) { const fb = bandAt(t); if (fb) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(110,124,160,${0.55 * fb.a})`; g.fillRect(0, 0, W, H); g.restore(); } }
  const cb = O.band && !solo ? bandAt(t) : null;
  if (cb) {
    const T = buf(2), tk = T.getContext('2d')!; paintBand(tk, cb); featherCut(tk, true);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(T, 0, 0); g.restore();
  }
  // foreground grass, out of focus
  if (!FG) FG = mk(W, H);
  const fk = FG.getContext('2d')!; fk.setTransform(1, 0, 0, 1, 0, 0); fk.clearRect(0, 0, W, H); fk.setTransform(g.getTransform()); drawBlades(fk, S.fg, t, p, PAN);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'blur(4px)'; g.drawImage(FG, 0, 0); g.restore();
  }
  // dust motes settle into the light at the end
  if (O.motes && !solo) motes(g, t, p, 0.85 * sstep(18.5, 20.5, t) + 0.25);
  g.restore();
  if (solo || !O.post) return;
  // ---- post ----
  // backlight glow around the sun over the tree edges
  g.save(); g.globalCompositeOperation = 'screen';
  const sg = g.createRadialGradient(sunX, SUN.y, 0, sunX, SUN.y, 420);
  sg.addColorStop(0, 'rgba(255,244,205,0.3)'); sg.addColorStop(1, 'rgba(255,244,205,0)'); g.fillStyle = sg; g.fillRect(0, 0, W, H); g.restore();
  // bloom
  if (!BLM) BLM = mk(480, 270);
  const bk = BLM.getContext('2d')!; bk.clearRect(0, 0, 480, 270); bk.filter = 'brightness(1.05) contrast(2.2) blur(6px)'; bk.drawImage(out, 0, 0, 480, 270); bk.filter = 'none';
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.14; g.drawImage(BLM, 0, 0, W, H); g.restore();
  // warm lights, cool shade (teal / indigo in the darks)
  g.save();
  g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(20,38,80,0.1)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,212,140,0.22)'; g.fillRect(0, 0, W, H);
  g.restore();
  // depth of field: the bottom ~13% goes soft
  const T = buf(2), tk = T.getContext('2d')!;
  tk.filter = 'blur(3.2px)'; tk.drawImage(out, 0, 0); tk.filter = 'none';
  tk.globalCompositeOperation = 'destination-in';
  const dg = tk.createLinearGradient(0, H * 0.85, 0, H * 0.97); dg.addColorStop(0, 'rgba(0,0,0,0)'); dg.addColorStop(1, 'rgba(0,0,0,1)');
  tk.fillStyle = dg; tk.fillRect(0, 0, W, H);
  g.drawImage(T, 0, 0);
  // halation: brightest parts glow warm
  if (!HAL) HAL = mk(384, 216);
  const hk = HAL.getContext('2d')!; hk.globalCompositeOperation = 'source-over'; hk.clearRect(0, 0, 384, 216);
  hk.filter = 'brightness(0.95) contrast(4.5) saturate(0.6) blur(6px)'; hk.drawImage(out, 0, 0, 384, 216); hk.filter = 'none';
  hk.globalCompositeOperation = 'multiply'; hk.fillStyle = 'rgb(255,196,120)'; hk.fillRect(0, 0, 384, 216);
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.1; g.drawImage(HAL, 0, 0, W, H); g.restore();
  // grade + vignette
  const lt = g.createLinearGradient(0, 0, W, H); lt.addColorStop(0, 'rgba(255,226,160,0.10)'); lt.addColorStop(1, 'rgba(40,70,110,0.10)');
  g.fillStyle = lt; g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H * 0.5, H * 0.45, W / 2, H * 0.5, H * 1.08);
  v.addColorStop(0, 'rgba(15,30,30,0)'); v.addColorStop(1, 'rgba(8,20,18,0.3)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  // film grain, ~2.5%, on 12s
  if (!GRAIN) {
    GRAIN = mk(W + 64, H + 64); const gk = GRAIN.getContext('2d')!, id = gk.createImageData(GRAIN.width, GRAIN.height), q = rng(2468);
    for (let i = 0; i < id.data.length; i += 4) { const val = 128 + (q() + q() + q() - 1.5) * 90; id.data[i] = id.data[i + 1] = id.data[i + 2] = val; id.data[i + 3] = 255; }
    gk.putImageData(id, 0, 0);
  }
  const fr = Math.floor(t * 12), ox = -((fr * 37) % 64), oy = -((fr * 23) % 64);
  if (O.grain) { g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.06; g.drawImage(GRAIN, ox, oy); g.restore(); }
  void wind; void contactShadow;
}
