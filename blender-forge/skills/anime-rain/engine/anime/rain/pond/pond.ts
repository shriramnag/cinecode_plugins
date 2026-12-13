// "Rainy Forest Pond" (20 s). The rain engine on open water: the pond takes the lower 48% of the frame.
// Painted once at rest: overcast sky (hillside cumulus, greyed), misty ridges, two flat rows of trees, the bank
// (ground rows), shrubs/reeds/lip along the shore, the stone lantern, foreground rocks.
// Per frame: live trees in a unified breeze; the pond = every layer mirrored about its own ground line into
// a half-res buffer, then resampled through a displacement map that every ripple ring writes into (crest + trough),
// so the reflections bend as the rings pass; crisp rings, 2-frame splash crowns, bobbing pads; rain in depth bands.
import {W, H, M, REST, Cam, proj, pr, kAt, groundY, setXf, drawRows, setRest, rowZ, LENS, FLIPK} from '../cam';
import {Rain, drawBand, eachLanding, ringAt, ringGeom, splashAt, drawDrips, Drip, hu, RING, SPLASH_T, setRainRest} from '../rain';
import {mk, rng, lantern as paintLantern, PW} from '../cozy/paintCozy';
import {buildTree} from '../../tree/paintTree2';
import {SPECIES} from '../../tree/species';
import {plant, HTree, Look, drawTree, clearBases, WOOD} from '../../hillside/trees';
import {setWindField} from '../../hillside/wind';
import {cumulus} from '../../hillside/clouds';

type C2 = CanvasRenderingContext2D; type V = [number, number]; type RGB = [number, number, number];
export const POND_SEC = 20;
export const PCAM: Cam = {f: 1250, cx: 960, cy: 470, h: 2.2, dx: 0, dz: 0};
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hx = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const h2 = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
const mixC = (a: string, b: string, k: number) => { const x = hx(a), y = hx(b); return `#${h2(lerp(x[0], y[0], k))}${h2(lerp(x[1], y[1], k))}${h2(lerp(x[2], y[2], k))}`; };
function vn(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hu(xi, yi, s), hu(xi + 1, yi, s), u), lerp(hu(xi, yi + 1, s), hu(xi + 1, yi + 1, s), u), v);
}
const fbm = (x: number, y: number, s: number, o = 4) => { let t = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { t += a * vn(x * f, y * f, s + i * 17); a *= 0.5; f *= 2.03; } return t / (1 - Math.pow(0.5, o)); };
function poly(g: C2, P: V[]) { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); }

// ---------- the world ----------
const VIS = 70, HZ = '#a9b5be';                              // rain visibility (m), cool blue-grey veil
const haze = (Z: number) => 1 - Math.exp(-Z / VIS);
export const shoreZ = (X: number) => 20 + 13 * Math.exp(-(((X + 1) / 12.5) ** 2));   // the far bank curves back at the centre
// the near corners are land (mud, rocks, grass): tested at rest in screen space
const cornerLand = (x: number, y: number) => { const e = 0.3 * (fbm(x * 0.012, y * 0.02, 5, 3) - 0.5); return ((x - 30) / 420) ** 2 + ((y - 1130) / 255) ** 2 < 1 + e || ((x - 1915) / 450) ** 2 + ((y - 1105) / 275) ** 2 < 1 + e; };
const nearLand = (X: number, Z: number) => { const [x, y] = pr(X, 0, Z); return cornerLand(x - M, y); };
export const isWater = (X: number, Z: number) => Z < shoreZ(X) - 0.05 && !nearLand(X, Z);
const LS = 1.5;                                                // the lantern is painted 1.5x (a tall old kasuga lantern)
export const LANT = {X: -10.2, Z: 0, fireY: 1.09 * LS, front: 0.09 * LS};
LANT.Z = shoreZ(LANT.X) + 0.9;
const TOPM = 560;                                              // sky painted above the frame too (the near water mirrors it)

// ---------- breeze: calm -> a light gust 6-12 s -> settle ----------
function gustEnv(t: number) { return ease((t - 6) / 2.2) * (1 - ease((t - 11) / 2.4)) * (0.86 + 0.14 * Math.sin(t * 2.3)); }
export const AIR0 = 0.9;                                    // 0.88 / 5.5 -> ~9 degrees, the gust leans it to ~12
export const air = (t: number) => AIR0 + 0.06 * Math.sin(t * 0.41 + 0.7) + 0.62 * gustEnv(t);     // ~9 deg calm, ~15 deg in the gust
const treeWind = (x: number, t: number) => 0.14 + 0.05 * Math.sin(t * 0.6 - x * 0.002) + 1.2 * gustEnv(t - x / W * 0.8);
const breeze = (x: number, t: number, ph: number) => 0.14 + 0.07 * Math.sin(t * 1.2 - x * 0.004 + ph) + 0.66 * gustEnv(t - x / W * 0.8);
export function camAt(t: number): Cam { const u = ease(t / POND_SEC); return {...PCAM, dz: 1.1 * u, dx: 0.22 * u - 0.06}; }

export const RAIN: Rain = {
  seed: 23, amount: 1, v: 5.5, shutter: 1 / 24, size: 1, air, col: [160, 174, 188], colW: [226, 186, 140],
  warm: (X, Y, Z) => (X - LANT.X) ** 2 + (Y - LANT.fireY) ** 2 + (Z - LANT.Z) ** 2 < 6.5,
  bands: [
    {z0: 60, z1: 160, n: 1800, a: 0.12, w: 0.7},
    {z0: 36, z1: 60, n: 1050, a: 0.15, w: 0.8},
    {z0: 26, z1: 36, n: 680, a: 0.17, w: 0.9, splash: true},
    {z0: 16, z1: 26, n: 680, a: 0.2, w: 1.0, splash: true},
    {z0: 10, z1: 16, n: 500, a: 0.23, w: 1.15, splash: true},
    {z0: 6.5, z1: 10, n: 350, a: 0.26, w: 1.35, splash: true},
    {z0: 4.4, z1: 6.5, n: 210, a: 0.3, w: 1.6, splash: true},
    {z0: 2.4, z1: 4.4, n: 85, a: 0.17, w: 2.1, soft: true},
    {z0: 1.0, z1: 2.4, n: 30, a: 0.13, w: 4.5, soft: true, vm: 1.4, sm: 1.9},   // past the lens: sparse, fast, blurred
  ],
  cull: () => false,
  land: (X, Z) => (isWater(X, Z) ? 2 : 0),
};

// ---------- painted once ----------
type Spr = {c: HTMLCanvasElement; x: number; y: number; Z: number};
type LiveTree = {T: HTree; Z: number};
export type Pond = {sky: HTMLCanvasElement; flats: Spr[]; land: HTMLCanvasElement; bank: Spr[]; lantern: Spr; rocks: Spr[]; trees: LiveTree[]};

function paintSky() {
  const c = mk(PW, H + TOPM), g = c.getContext('2d')!, oy = TOPM, cx = PW / 2;
  const gr = g.createLinearGradient(0, 0, 0, oy + REST.cy + 30);
  gr.addColorStop(0, '#76828f'); gr.addColorStop(0.35, '#86929d'); gr.addColorStop(0.8, '#a4afb8'); gr.addColorStop(1, '#b4bec5');
  g.fillStyle = gr; g.fillRect(0, 0, PW, H + TOPM);
  // silver breaks near the centre-top (and above the frame, where the near water looks)
  for (const [x, y, r, a] of [[cx - 40, oy - 260, 820, 0.75], [cx + 140, oy + 110, 480, 0.5], [cx - 260, oy - 20, 380, 0.38]] as number[][]) {
    const sg = g.createRadialGradient(x, y, 0, x, y, r); sg.addColorStop(0, `rgba(226,231,234,${a})`); sg.addColorStop(1, 'rgba(226,231,234,0)'); g.fillStyle = sg; g.fillRect(0, 0, PW, H + TOPM);
  }
  // layered rain clouds: hillside cumulus shapes, flattened, greyed and softened
  const cl = mk(PW, H + TOPM), ck = cl.getContext('2d')!, r = rng(61), sun = {x: cx, y: -400};
  for (let i = 0; i < 26; i++) {
    const layer = i / 26, y = oy - 380 + layer * (REST.cy + 300) + (r() - 0.5) * 60, sx = 1.9 - layer * 1.2 + r() * 0.4;
    cumulus(ck, r() * PW, y, sx, 0.15 + layer * 0.4, 900 + i, 0.5 + r() * 0.3, sun);
  }
  ck.globalCompositeOperation = 'source-atop';
  const tg = ck.createLinearGradient(0, 0, 0, H + TOPM); tg.addColorStop(0, 'rgba(112,124,138,0.62)'); tg.addColorStop(1, 'rgba(156,168,178,0.6)');
  ck.fillStyle = tg; ck.fillRect(0, 0, PW, H + TOPM);
  g.filter = 'blur(14px)'; g.globalAlpha = 0.5; g.drawImage(cl, 0, 0); g.filter = 'blur(5px)'; g.globalAlpha = 0.35; g.drawImage(cl, 0, 0); g.globalAlpha = 1;
  // heavy dark rain clouds: big low-contrast masses, darkest at the top and the sides
  { const dk = mk(PW, H + TOPM), dg = dk.getContext('2d')!, r2 = rng(717);
    for (let i = 0; i < 22; i++) {
      const x = r2() * PW, y = oy - 420 + r2() * (REST.cy + 260), side = Math.abs(x - cx) / (PW / 2);
      if (side < 0.22 && y < oy + 60 && r2() < 0.75) continue;                 // leave the silver break open
      cumulus(dg, x, y, 1.6 + r2() * 1.2, 0.2 + r2() * 0.3, 1700 + i, 0.55 + r2() * 0.35, sun);
    }
    dg.globalCompositeOperation = 'source-atop';
    const tg2 = dg.createLinearGradient(0, 0, 0, H + TOPM); tg2.addColorStop(0, 'rgb(58,66,78)'); tg2.addColorStop(0.6, 'rgb(76,86,98)'); tg2.addColorStop(1, 'rgb(104,114,124)');
    dg.fillStyle = tg2; dg.fillRect(0, 0, PW, H + TOPM);
    g.filter = 'blur(18px)'; g.globalAlpha = 0.6; g.drawImage(dk, 0, 0); g.filter = 'blur(6px)'; g.globalAlpha = 0.3; g.drawImage(dk, 0, 0); g.globalAlpha = 1; g.filter = 'none'; }
  // soft stratus streaks
  g.filter = 'blur(24px)';
  for (let i = 0; i < 46; i++) { const x = r() * PW, y = r() * (oy + REST.cy * 0.9), rx = 200 + r() * 420, ry = rx * (0.12 + r() * 0.1);
    g.fillStyle = r() < 0.55 ? 'rgba(96,108,122,0.22)' : 'rgba(214,220,226,0.2)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
  g.filter = 'none';
  // the rain veil thickens toward the horizon
  const hz = g.createLinearGradient(0, oy + REST.cy - 160, 0, oy + REST.cy + 20); hz.addColorStop(0, 'rgba(169,181,190,0)'); hz.addColorStop(1, 'rgba(169,181,190,0.85)');
  g.fillStyle = hz; g.fillRect(0, 0, PW, H + TOPM);
  return c;
}
function ridge(Z: number, yAbove: number, seed: number, col: string, amp: number) {
  const c = mk(PW, H), g = c.getContext('2d')!, k = kAt(Z), base = groundY(Z), r = rng(seed);
  const top = (x: number) => base - yAbove * k * (0.5 + 0.5 * fbm(x * 0.0015, 0.3, seed, 3)) - amp * (fbm(x * 0.007, 1.7, seed + 3, 3) - 0.5);
  g.fillStyle = col; g.beginPath(); g.moveTo(0, base + 3); for (let x = 0; x <= PW; x += 5) g.lineTo(x, top(x)); g.lineTo(PW, base + 3); g.closePath(); g.fill();
  for (let x = 0; x < PW; x += 4 + r() * 7) { const rr = (0.5 + r()) * Math.max(2.5, k * 2.4); g.beginPath(); g.arc(x, top(x) + rr * 0.45, rr, 0, Math.PI * 2); g.fill(); }
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = HZ; g.globalAlpha = haze(Z) * 0.8; g.fillRect(0, 0, PW, H);
  g.globalAlpha = 1; const mg = g.createLinearGradient(0, base - yAbove * k * 0.5, 0, base); mg.addColorStop(0, 'rgba(169,181,190,0)'); mg.addColorStop(1, 'rgba(169,181,190,0.6)'); g.fillStyle = mg; g.fillRect(0, 0, PW, H);
  return c;
}
// a flat row of trees at depth Z, darker and wet, misted
function treeRow(Z: number, seed: number, ids: string[], h0: number, h1: number, step: number) {
  const c = mk(PW, H), g = c.getContext('2d')!, k = kAt(Z), r = rng(seed), flats = new Map<string, HTMLCanvasElement>();
  for (let x = -40; x < PW + 40; x += step * k * (0.6 + r() * 0.8)) {
    const id = ids[(r() * ids.length) | 0], key = id + (1 + ((r() * 2) | 0)); if (!flats.has(key)) flats.set(key, buildTree(+key.slice(-1), SPECIES[id]));
    const X = (x - M - REST.cx) / k, centre = Math.exp(-((X * k / 700) ** 2)), hm = lerp(h0, h1, r()) * (1 - 0.25 * centre), m = hm * k / 818, base = groundY(Z) + r() * 2;
    g.drawImage(flats.get(key)!, x - 337 * m, base - 1066 * m, 720 * m, 1280 * m);
  }
  const sh = [buildTree(1, SPECIES.shrub), buildTree(2, SPECIES.shrub)];
  for (let x = -40; x < PW + 40; x += 0.45 * k + r() * 0.5 * k) { const hm = 2.6 + r() * 2.2, m = hm * k / 300, b = groundY(Z) + 1; g.drawImage(sh[(r() * 2) | 0], x - 337 * m, b - 1066 * m, 720 * m, 1280 * m); }
  g.globalCompositeOperation = 'source-atop';
  g.filter = 'none'; g.fillStyle = 'rgba(16,30,34,0.3)'; g.fillRect(0, 0, PW, H);
  g.fillStyle = HZ; g.globalAlpha = haze(Z) * 1.05; g.fillRect(0, 0, PW, H);
  g.globalAlpha = 1; const mg = g.createLinearGradient(0, groundY(Z) - 3 * k, 0, groundY(Z)); mg.addColorStop(0, 'rgba(169,181,190,0)'); mg.addColorStop(1, 'rgba(169,181,190,0.5)'); g.fillStyle = mg; g.fillRect(0, 0, PW, H);
  return c;
}
// the ground: far bank (grass, a wet mud margin at the water) and the two near corners (mud and moss); water stays clear
function paintLand() {
  const c = mk(PW, H), g = c.getContext('2d')!, id = g.createImageData(PW, H), d = id.data, y0 = Math.ceil(REST.cy + 2);
  const G1 = hx('#16200f'), G2 = hx('#25321d'), MUD = hx('#1d211b'), NM = hx('#121812'), NM2 = hx('#24301e'), HZC = hx(HZ);
  for (let y = y0; y < H; y++) {
    const Z = rowZ(y + 0.5), hz = haze(Z);
    for (let x = 0; x < PW; x++) {
      const X = (x - M - REST.cx) * Z / REST.f, sz = shoreZ(X), i = (y * PW + x) * 4;
      let col: RGB | null = null;
      if (cornerLand(x - M, y)) { const m = fbm(X * 1.3, Z * 1.3, 7, 4); col = [lerp(NM[0], NM2[0], m), lerp(NM[1], NM2[1], m), lerp(NM[2], NM2[2], m)]; }
      else if (Z >= sz - 0.05) {
        const e = clamp((Z - sz) / 0.7), m = fbm(X * 0.5, Z * 0.9, 3, 4);
        const gr: RGB = [lerp(G1[0], G2[0], m), lerp(G1[1], G2[1], m), lerp(G1[2], G2[2], m)];
        col = [lerp(MUD[0], gr[0], e), lerp(MUD[1], gr[1], e), lerp(MUD[2], gr[2], e)];
      }
      if (!col) continue;
      d[i] = lerp(col[0], HZC[0], hz * 0.75); d[i + 1] = lerp(col[1], HZC[1], hz * 0.75); d[i + 2] = lerp(col[2], HZC[2], hz * 0.75); d[i + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  return c;
}
// along the shore: the mud lip, grass tufts, reeds, low shrubs; binned by depth so each bin mirrors about its own line
function paintBank(): Spr[] {
  const bins = [[0, 25.2], [25.2, 27.4], [27.4, 29.4], [29.4, 99]], out: Spr[] = [];
  const shrub = [buildTree(1, SPECIES.shrub), buildTree(2, SPECIES.shrub)], HZC = HZ;
  for (const [z0, z1] of bins) {
    const c = mk(PW, H), g = c.getContext('2d')!, r = rng((z0 * 10) | 0);
    // the lip: a thin dark wet edge standing proud of the water
    for (let X = -48; X < 48; X += 0.25) {
      const Z = shoreZ(X); if (Z < z0 || Z >= z1) continue;
      const hl = 0.03 + 0.05 * (0.5 + 0.5 * Math.sin(X * 1.7) * Math.sin(X * 0.53 + 1)), a = pr(X, 0, Z), b = pr(X + 0.26, 0, shoreZ(X + 0.26)), a2 = pr(X, hl, Z + 0.05), b2 = pr(X + 0.26, hl, shoreZ(X + 0.26) + 0.05);
      g.fillStyle = mixC(Math.sin(X * 7.3) > 0 ? '#1f241b' : '#181d15', HZC, haze(Z) * 0.6); poly(g, [a, b, b2, a2]); g.fill();
      g.strokeStyle = `rgba(190,202,208,${0.05 * (1 - haze(Z))})`; g.lineWidth = 1; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    // vegetation just behind the lip
    for (let X = -48; X < 48; X += 0.3 + r() * 0.4) {               // grass hanging over the lip toward the water
      const Z = shoreZ(X) - 0.02; if (Z < z0 || Z >= z1 || r() < 0.35) continue;
      const [x, y] = pr(X, 0.1, Z), k = kAt(Z), hz = haze(Z);
      for (let j = 0; j < 6; j++) { const bx = x + (r() - 0.5) * 0.3 * k, h = (0.15 + r() * 0.25) * k, dx = (r() - 0.5) * 0.3 * k;
        g.strokeStyle = mixC(r() < 0.5 ? '#26381f' : '#3b5232', HZC, hz * 0.9); g.lineWidth = Math.max(0.7, k * 0.008); g.beginPath(); g.moveTo(bx, y); g.quadraticCurveTo(bx + dx * 0.3, y - h * 0.8, bx + dx, y - h * 0.4 + r() * h * 0.9); g.stroke(); }
    }
    for (let X = -48; X < 48; X += 0.3 + r() * 0.45) {
      const Z = shoreZ(X) + 0.15 + Math.pow(r(), 1.6) * 4.5; if (Z < z0 || Z >= z1) continue;
      const [x, y] = pr(X, 0, Z), k = kAt(Z), hz = haze(Z), nearL = Math.abs(X - LANT.X) < 0.9, u = r();
      if (!nearL && u < 0.42) {                                  // a low wet shrub
        const hm = 1.4 + r() * 1.8, m = hm * k / 300, cc = mk(720 * m, 1280 * m), kk = cc.getContext('2d')!;
        kk.filter = 'brightness(0.66) saturate(0.8)'; kk.drawImage(shrub[(r() * 2) | 0], 0, 0, cc.width, cc.height); kk.filter = 'none';
        kk.globalCompositeOperation = 'destination-out'; { const eg = kk.createLinearGradient(0, 930 * m, 0, 1040 * m); eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,1)'); kk.fillStyle = eg; kk.fillRect(0, 900 * m, cc.width, cc.height); }
        kk.globalCompositeOperation = 'source-atop'; kk.fillStyle = HZC; kk.globalAlpha = hz * 0.95; kk.fillRect(0, 0, cc.width, cc.height);
        g.drawImage(cc, x - 337 * m, y - 1066 * m); continue;
      }
      const reed = !nearL && u < 0.62, n = reed ? 7 + ((r() * 6) | 0) : 10 + ((r() * 10) | 0), hh = (reed ? 0.9 + r() * 0.7 : 0.25 + r() * 0.35) * k;
      g.lineCap = 'round';
      for (let j = 0; j < n; j++) {
        const bx = x + (r() - 0.5) * 0.4 * k, bend = (r() - 0.5) * 0.5 + 0.12, h = hh * (0.5 + 0.5 * r());
        g.strokeStyle = mixC(r() < 0.5 ? '#2a3d26' : '#41573a', HZC, hz * 0.9); g.lineWidth = Math.max(0.7, k * (reed ? 0.012 : 0.008));
        g.beginPath(); g.moveTo(bx, y); g.quadraticCurveTo(bx + bend * h * 0.2, y - h * 0.6, bx + bend * h * 0.6, y - h); g.stroke();
        if (reed && r() < 0.18) { g.fillStyle = mixC('#4a3424', HZC, hz * 0.85); g.beginPath(); g.ellipse(bx + bend * h * 0.6, y - h, k * 0.018, k * 0.06, bend * 0.5, 0, Math.PI * 2); g.fill(); }
      }
    }
    // a dense, uneven band of wet grass and sedge right along the water: breaks the straight edge, hides stem bases
    { const q = rng(((z0 * 10) | 0) + 4242);
      for (let X = -48; X < 48; X += 0.1 + q() * 0.12) {
        const Z = shoreZ(X) + 0.04 + q() * 0.45; if (Z < z0 || Z >= z1) continue;
        const [x, y] = pr(X, 0, Z), k = kAt(Z), hz = haze(Z), tall = 0.5 + 0.5 * Math.sin(X * 0.9 + 1.3) * Math.sin(X * 0.37), n = 5 + ((q() * 7) | 0);
        for (let j = 0; j < n; j++) {
          const bx = x + (q() - 0.5) * 0.25 * k, h = (0.12 + q() * 0.3 + 0.35 * tall * q()) * k, bend = (q() - 0.5) * 0.9, droop = q() < 0.25;
          g.strokeStyle = mixC(q() < 0.6 ? '#1a2716' : '#2c3d24', HZC, hz * 0.7); g.lineWidth = Math.max(0.7, k * 0.009); g.lineCap = 'round';
          g.beginPath(); g.moveTo(bx, y);
          if (droop) g.quadraticCurveTo(bx + bend * h * 0.5, y - h * 0.7, bx + bend * h * 0.9, y - h * 0.15 + q() * h * 0.35);   // arching over toward the water
          else g.quadraticCurveTo(bx + bend * h * 0.15, y - h * 0.6, bx + bend * h * 0.45, y - h);
          g.stroke();
        }
      } }
    out.push({c, x: 0, y: 0, Z: (Math.max(z0, 20.3) + Math.min(z1, 34)) / 2});
  }
  return out;
}
// a dark wet mossy rock at the water's edge
function rock(Z: number, wM: number, hM: number, seed: number) {
  const k = kAt(Z), w = wM * k * 1.3, h = hM * k * 1.25, c = mk(w, h), g = c.getContext('2d')!, r = rng(seed);
  const cx = w / 2, by = h * 0.97, rx = wM * k * 0.5, ry = hM * k;
  const prof = (u: number) => ry * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.2)), 0.75) * (1 + 0.07 * Math.sin(u * 4 + seed) + 0.03 * Math.sin(u * 11 + seed * 2));
  const shape = () => { g.beginPath(); g.moveTo(cx - rx, by); for (let i = 0; i <= 60; i++) { const u = -1 + 2 * i / 60; g.lineTo(cx + u * rx, by - prof(u)); } g.lineTo(cx + rx, by); g.closePath(); };
  const bg = g.createLinearGradient(0, by - ry, 0, by); bg.addColorStop(0, '#3e4440'); bg.addColorStop(1, '#101312'); g.fillStyle = bg; shape(); g.fill();
  g.save(); shape(); g.clip();
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(10,12,11,0.25)' : 'rgba(120,130,126,0.12)'; g.beginPath(); g.ellipse(r() * w, by - r() * ry * 1.1, k * (0.01 + r() * 0.03), k * (0.006 + r() * 0.015), r() * 3, 0, Math.PI * 2); g.fill(); }   // pitted stone
  for (let i = 0; i < 60; i++) { const u = (r() - 0.5) * 1.7, x = cx + u * rx; g.fillStyle = r() < 0.6 ? 'rgba(40,66,34,0.85)' : 'rgba(60,90,48,0.8)'; g.beginPath(); g.ellipse(x, by - prof(u) * (0.9 + r() * 0.15), rx * (0.04 + r() * 0.1), ry * (0.03 + r() * 0.06), 0, 0, Math.PI * 2); g.fill(); }   // moss clings to the top
  for (let i = 0; i < 30; i++) { const x = cx + (r() - 0.5) * rx * 1.9; g.fillStyle = 'rgba(30,50,28,0.7)'; g.beginPath(); g.ellipse(x, by - r() * ry * 0.15, rx * (0.05 + r() * 0.08), ry * (0.03 + r() * 0.05), 0, 0, Math.PI * 2); g.fill(); }
  const gl = g.createLinearGradient(0, by - ry, 0, by - ry * 0.4); gl.addColorStop(0, 'rgba(206,218,224,0.32)'); gl.addColorStop(1, 'rgba(206,218,224,0)'); g.fillStyle = gl; g.fillRect(0, 0, w, h);
  g.restore();
  g.strokeStyle = 'rgba(222,232,236,0.5)'; g.lineWidth = Math.max(1, k * 0.006); g.beginPath(); for (let i = 0; i <= 24; i++) { const u = -0.8 + i / 24 * 0.8; g.lineTo(cx + u * rx, by - prof(u) + 2); } g.stroke();
  return {c, ox: cx, oy: by};
}
// live trees on the far bank (left and right clusters, smaller ones in the centre gap)
const FRONT: [number, number, string, number, number, boolean?][] = [
  [-22, 4.5, 'fir', 1, 11], [-19.8, 2.8, 'birch', 1, 10], [-17.5, 1.6, 'oak', 2, 9], [-15.6, 3.6, 'poplar', 1, 12.5], [-14.5, 6.5, 'pine', 1, 11.5],
  [-12.2, 2.4, 'linden', 1, 8.6], [-10.9, 4.6, 'spread', 1, 7.5], [-8.3, 5.5, 'fir', 2, 9.5], [-6.6, 1.8, 'autumn', 1, 6.8, true], [-5.0, 3.4, 'birch', 2, 8.5],
  [-3.2, 4, 'faded', 1, 6], [-0.8, 6, 'poplar', 2, 8], [2.6, 5, 'teal', 2, 5.4], [4.4, 3.4, 'gold', 1, 6, true],
  [6.6, 1.6, 'rust', 1, 6.4, true], [8.1, 3.8, 'birch', 1, 9.5], [9.6, 5.5, 'oak', 1, 9.2], [11.8, 2.2, 'teal', 1, 8.6], [13.4, 4.0, 'poplar', 1, 12],
  [15, 6, 'pine', 2, 12], [17.2, 2.6, 'fir', 2, 10.5], [18.9, 5, 'spread', 2, 8], [20.5, 4, 'linden', 2, 9.5], [22.6, 2.5, 'birch', 2, 10],
];
export function paintPond(): Pond {
  setRest(PCAM); setRainRest(PCAM); RING.size = 0.3; RING.share = 0.6; RING.alpha = 0.62; buildClumps();
  const sky = paintSky();
  const flats: Spr[] = [
    {c: ridge(150, 26, 3, '#8796a2', 34), x: 0, y: 0, Z: 150},
    {c: ridge(90, 12, 7, '#6f808b', 22), x: 0, y: 0, Z: 90},
    {c: treeRow(58, 808, ['fir', 'pine', 'teal', 'oak', 'fir', 'linden'], 9, 13, 0.6), x: 0, y: 0, Z: 58},
    {c: treeRow(45, 909, ['pine', 'fir', 'teal', 'faded', 'fir', 'pine'], 9, 14, 0.5), x: 0, y: 0, Z: 45},
  ];
  const land = paintLand(), bank = paintBank();
  const L = paintLantern(LANT.Z / LS), [lx, ly] = pr(LANT.X, 0, LANT.Z);
  const lantern: Spr = {c: L.c, x: lx - L.ox, y: ly - L.oy, Z: LANT.Z};
  const rocks: Spr[] = [];
  for (const [X, Z, w, h, s] of [[-4.0, 5.9, 1.4, 0.5, 1], [-3.0, 5.0, 0.9, 0.34, 2], [-5.4, 7.4, 1.0, 0.4, 3], [3.9, 6.0, 1.5, 0.55, 4], [3.0, 5.1, 0.8, 0.3, 5], [5.3, 7.8, 1.1, 0.45, 6]]) {
    const o = rock(Z, w, h, 700 + s), [x, y] = pr(X, 0, Z); rocks.push({c: o.c, x: x - o.ox, y: y - o.oy, Z});
  }
  const trees: LiveTree[] = [];
  WOOD.rows = 4;                                                     // fine wood slices: the strong gust bends, never tears
  for (const [X, dZ, id, seed, hm, muted] of FRONT) {
    const Z = shoreZ(X) + dZ, [x, y] = pr(X, 0, Z), hmax = REST.h + (REST.cy - 150) * Z / REST.f, sc = Math.min(hm, hmax * (0.8 + 0.2 * hu(seed, X | 0))) * kAt(Z) / 620;
    const Lk: Look = {filter: muted ? 'brightness(0.72) saturate(0.62) hue-rotate(-6deg)' : 'brightness(0.76) saturate(0.78) hue-rotate(-8deg)', hz: haze(Z) * 0.92, hzCol: HZ, blur: 0};
    const T = plant(id, seed, x - M, y, sc, 1, Lk); T.amp = 125;           // default 26; 62 read too small; 160 tore branches apart in the gust
    trees.push({T, Z});
  }
  // shrubs tucked around the trunks so no tree stands on a bare base
  FRONT.forEach(([X0, dZ], i) => { for (let j = 0; j < 2; j++) {
    if (hu(i, j, 57) > (j ? 0.45 : 0.85)) continue;
    const X = X0 + (hu(i, j, 58) - 0.5) * 2.2, Z = Math.max(shoreZ(X) + 0.5, shoreZ(X0) + dZ - 0.4 - hu(i, j, 60) * 0.8);
    if (Math.abs(X - LANT.X) < 1.1 && Z < LANT.Z + 1.5) continue;
    const [x, y] = pr(X, 0, Z), hm = 1.3 + hu(i, j, 61) * 1.3, sc = (hm * kAt(Z) / 300) * 818 / 620;
    const Lk: Look = {filter: 'brightness(0.62) saturate(0.75) hue-rotate(-8deg)', hz: haze(Z) * 0.92, hzCol: HZ, blur: 0};
    const T = plant(hu(i, j, 59) < 0.55 ? 'shrub' : 'shrubDry', 1 + j, x - M, y, sc, 1, Lk);
    if (T.flat) { const c = T.flat, kk = c.getContext('2d')!, ks = T.s, pad = (c.width - 720 * ks) / 2, eg = kk.createLinearGradient(0, 935 * ks + pad, 0, 1045 * ks + pad);
      eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,1)'); kk.globalCompositeOperation = 'destination-out'; kk.fillStyle = eg; kk.fillRect(0, 935 * ks + pad, c.width, c.height); kk.globalCompositeOperation = 'source-over'; }
    trees.push({T, Z});
  } });
  clearBases(); WOOD.rows = 1;
  return {sky, flats, land, bank, lantern, rocks, trees};
}

// ---------- per frame ----------
const BUF: Record<string, HTMLCanvasElement> = {};
const buf = (k: string, w = W, h = H) => { let b = BUF[k]; if (!b) { b = mk(w, h); BUF[k] = b; } return b; };
const RS = 1, RW = W * RS, RH = H * RS;                        // the mirror buffer's scale (full res: the warp stays crisp)
let DX: Float32Array | null = null, DY: Float32Array | null = null, OUT: ImageData | null = null, GX: Float32Array | null = null;
type Ring = {X: number; Z: number; age: number; s: number; seed: number; crisp: boolean};
type Item = {key: number; draw: () => void};
// rings spread evenly over the visible water (screen-uniform, so the far water gets as many as the near)
function pondRings(t: number, amount: number, fn: (X: number, Z: number, age: number, seed: number) => void) {
  const rate = 190 * amount, life = 0.75, e1 = Math.floor(t * rate), ys = REST.cy + REST.f * REST.h / shoreZ(0);
  for (let e = e1; e > e1 - Math.ceil(rate * life) - 2; e--) {
    const te = (e + hu(e, 41) * 0.9) / rate, age = t - te; if (age < 0 || age >= life) continue;
    const yr = ys + 4 + hu(e, 43) * (H + 40 - ys), Z = REST.f * REST.h / (yr - REST.cy), X = (hu(e, 42) * (W + 200) - 100 - REST.cx) * Z / REST.f;
    if (!isWater(X, Z)) continue;
    fn(X, Z, age, e * 7 + 3);
  }
}
// teaching switches: rain slices, one flat layer, mirror tint / shimmer off, ring size, a fixed wind
export type PondLayer = 'sky' | 'ridge' | 'conifers' | 'grove' | 'water' | 'near' | 'rain';
export type PondOpts = {amount: number; warp: boolean; post: boolean; bands?: 'all' | 'far' | 'mid' | 'near' | 'flat'; shimmer?: boolean; tint?: boolean; ring?: number;
  /** lens crop rendered natively: scale s about (ox %, oy %) of the frame */
  view?: {s: number; ox: number; oy: number};
  /** hold the camera where it is at this time (no dolly) */
  lock?: number;
  /** a knob that changes during the clip: value goes from the opts value to `to` between t1 and t2 (clip time) */
  knob?: {key: 'amount' | 'ring'; to: number; t1: number; t2: number};
  /** draw only these layers on a transparent canvas (the exploded layer view) */
  only?: PondLayer[];
  /** the mirror folding down per layer, 0 (upright, hidden above the water) .. 1 (a true reflection) */
  flip?: {sky?: number; ridge?: number; tree?: number; lantern?: number}};
export const POND_DEFAULT: PondOpts = {amount: 1, warp: true, post: true};
const SLICE: Record<string, number[]> = {far: [0, 1, 2], mid: [3, 4, 5, 6], near: [7, 8]};
function rainFor(O: PondOpts): Rain {
  const b = O.bands ?? 'all';
  if (b === 'all') return {...RAIN, amount: O.amount};
  if (b === 'flat') return {...RAIN, amount: O.amount, bands: [{...RAIN.bands[4], z0: 6, z1: 40, n: 2600, a: 0.3, w: 1.3}]};   // one uniform layer: same streak everywhere
  return {...RAIN, amount: O.amount, bands: RAIN.bands.map((B, i) => (SLICE[b].includes(i) ? B : {...B, n: 0}))};
}
// the lens transform for things drawn in rest screen space (the foreground branch and grass)
let VIEW: [number, number, number] = [1, 0, 0];
const vt = (g: C2) => g.setTransform(VIEW[0], 0, 0, VIEW[0], VIEW[1], VIEW[2]);
const SPL: RGB = [214, 224, 230], HI: RGB = [214, 226, 232], LO: RGB = [10, 18, 22];

// heavy beads off the blurred branch (top-left), falling into the near pond
// floating lily pads and fallen leaves
const FLOAT: {X: number; Z: number; s: number; pad: boolean; a: number}[] = [
  {X: -1.9, Z: 8.4, s: 0.34, pad: true, a: 0.4}, {X: 2.3, Z: 11.5, s: 0.42, pad: true, a: 2.2}, {X: -4.6, Z: 14.2, s: 0.48, pad: true, a: 4.0},
  {X: -0.6, Z: 17.5, s: 0.2, pad: false, a: 2.6},
];
// tall wet grass and reeds on the near corners
type Clump = {X: number; Z: number; n: number; h: number; seed: number; reed: boolean};
const CLUMPS: Clump[] = [];
function buildClumps() { CLUMPS.length = 0; const r = rng(4343);
  for (let i = 0; i < 900 && CLUMPS.length < 80; i++) {
    const left = i % 2 === 0, X = left ? -7 + r() * 4.6 : 2.2 + r() * 5.4, Z = 4.4 + r() * 4.6;
    if (!nearLand(X, Z) || !nearLand(X + 0.2, Z) || !nearLand(X - 0.2, Z)) continue;
    CLUMPS.push({X, Z, n: 14 + ((r() * 14) | 0), h: 0.45 + r() * 0.7, seed: (r() * 1e6) | 0, reed: r() < 0.35});
  } }

// two koi gliding slowly around the lily pads, under the surface (veiled by the reflection)
const KOI = [
  {cx: -1.3, cz: 10.4, rx: 2.9, rz: 2.3, per: 38, ph: 0.4, dir: 1, L: 0.95, seed: 1, body: '#d8d0c2', spot: '#c9652a'},
  {cx: 1.5, cz: 12.8, rx: 2.4, rz: 1.8, per: 31, ph: 2.3, dir: -1, L: 0.8, seed: 2, body: '#d8d0c2', spot: '#c9652a'},
  {cx: -3.0, cz: 8.6, rx: 1.6, rz: 1.2, per: 26, ph: 4.1, dir: -1, L: 0.72, seed: 3, body: '#d98a3c', spot: '#b8541e'},
  {cx: 3.2, cz: 9.6, rx: 1.8, rz: 1.4, per: 29, ph: 1.2, dir: 1, L: 0.78, seed: 4, body: '#e0d8cc', spot: '#b33a22'},
  {cx: 0.2, cz: 15.5, rx: 3.0, rz: 1.8, per: 44, ph: 5.0, dir: 1, L: 0.9, seed: 5, body: '#d6a450', spot: '#c47a2c'},
];
function koiAt(F: typeof KOI[0], t: number): [number, number] { const a = F.ph + F.dir * Math.PI * 2 * t / F.per + 0.25 * Math.sin(t * 0.21 + F.seed); return [F.cx + F.rx * Math.cos(a) + 0.3 * Math.sin(a * 2.3), F.cz + F.rz * Math.sin(a)]; }
function koi(g: C2, cam: Cam, t: number) {
  const B = buf('koi'), k = B.getContext('2d')!; k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, W, H);
  for (const F of KOI) {
    const [hx, hz] = koiAt(F, t), [bx, bz] = koiAt(F, t - 0.15); let ux = hx - bx, uz = hz - bz; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
    const nx = -uz, nz = ux, N = 14, L = F.L;
    // spine in the water, projected; the body's width is laid out across the projected spine (seen a little from above,
    // so a fish swimming across the view still reads as a fish, not a line)
    const S: {x: number; y: number; k: number; w: number}[] = [];
    for (let i = 0; i <= N; i++) { const s = i / N, wag = 0.17 * L * s * s * Math.sin(t * 4.2 - s * 3.6 + F.seed), q = proj(cam, hx - ux * L * s + nx * wag, -0.12, hz - uz * L * s + nz * wag)!;
      S.push({x: q.x, y: q.y, k: q.k, w: L * q.k * (s < 0.82 ? 0.075 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08 + 0.1)), 0.7) : 0.012)}); }
    const nrm = (i: number): V => { const a = S[Math.max(0, i - 1)], b = S[Math.min(N, i + 1)], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; return [-dy / d, dx / d]; };
    const side = (sg: number, f = 1) => S.map((s, i) => { const n = nrm(i); return [s.x + n[0] * s.w * sg * f, s.y + n[1] * s.w * sg * f] as V; });
    k.save(); k.fillStyle = F.body; poly(k, [...side(1), ...side(-1).reverse()]); k.fill(); k.clip();
    for (const [s0, off, rr] of [[0.14, 0.35, 0.11], [0.42, -0.45, 0.13], [0.62, 0.4, 0.09]] as number[][]) {
      const i = Math.round(s0 * N), s = S[i], n = nrm(i), tx = S[Math.min(N, i + 1)].x - S[Math.max(0, i - 1)].x, ty = S[Math.min(N, i + 1)].y - S[Math.max(0, i - 1)].y;
      k.fillStyle = F.spot; k.beginPath(); k.ellipse(s.x + n[0] * s.w * off, s.y + n[1] * s.w * off, rr * L * s.k, rr * L * s.k * 0.55, Math.atan2(ty, tx), 0, Math.PI * 2); k.fill();
    }
    k.restore();
    // tail fan and pectoral fins
    const tl = S[N], n = nrm(N), tdx = tl.x - S[N - 2].x, tdy = tl.y - S[N - 2].y, td = Math.hypot(tdx, tdy) || 1, wagT = Math.sin(t * 4.2 - 3.9 + F.seed) * 0.8, fw = 0.1 * L * tl.k, fl = 0.18 * L * tl.k;
    k.fillStyle = 'rgba(220,180,150,0.75)'; poly(k, [[tl.x, tl.y], [tl.x + tdx / td * fl + n[0] * fw * (1 + wagT), tl.y + tdy / td * fl + n[1] * fw * (1 + wagT)], [tl.x + tdx / td * fl - n[0] * fw * (1 - wagT), tl.y + tdy / td * fl - n[1] * fw * (1 - wagT)]]); k.fill();
    for (const sd of [1, -1]) { const s = S[3], m = nrm(3); k.fillStyle = 'rgba(224,204,186,0.6)'; k.beginPath(); k.ellipse(s.x + m[0] * s.w * 1.6 * sd, s.y + m[1] * s.w * 1.6 * sd, 0.06 * L * s.k, 0.03 * L * s.k, Math.atan2(m[1], m[0]), 0, Math.PI * 2); k.fill(); }
  }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.68; g.filter = 'blur(1.3px)'; g.drawImage(B, 0, 0); g.restore();
}
// the koi wakes: faint, small, expanding rings trailing each fish (warp only, never drawn)
function koiWake(t: number, fn: (X: number, Z: number, age: number, seed: number) => void) {
  KOI.forEach((F, i) => { for (let j = 0; j < 7; j++) { const te = Math.floor(t / 0.3) * 0.3 - j * 0.3, a = t - te; if (a < 0 || a > 2) continue; const [X, Z] = koiAt(F, te); fn(X, Z, a * 0.36, 9000 + i * 100 + j); } });
}

// heavy beads on the blurred branch's leaf tips (screen anchors, held to the branch as it sways and as the camera moves)
const DANCH = [[214, 128, 12.5, 3.2, 0.1], [302, 142, 11.6, 4.1, 0.55], [394, 120, 12.8, 4.7, 0.8]];
function dripsAt(cam: Cam, t: number): Drip[] {
  const a = branchAng(t), cs = Math.cos(a), sn = Math.sin(a);
  return DANCH.map(([x0, y0, Z, per, ph]) => { const ux = x0 + 30, uy = y0 + 24, x = -30 + ux * cs - uy * sn, y = -24 + ux * sn + uy * cs;
    return {X: cam.dx + (x - cam.cx) * (Z - cam.dz) / cam.f, Y: cam.h + (cam.cy - y) * (Z - cam.dz) / cam.f, Z, per, ph}; });
}
// a burst of wet leaves torn off in the gust: most fly across and out, three land on the pond
type GLeaf = {t0: number; dur: number; a: number[]; b: number[]; land: boolean; col: string; sz: number; seed: number};
const GLEAF: GLeaf[] = [
  {t0: 6.4, dur: 3.6, a: [-15, 7, 25], b: [-1.5, 0, 10.5], land: true, col: '#8a5a2c', sz: 0.17, seed: 1},
  {t0: 7.0, dur: 3.2, a: [-12, 6, 21], b: [2.0, 0, 12.5], land: true, col: '#4f6a36', sz: 0.16, seed: 2},
  {t0: 8.1, dur: 3.0, a: [-9, 5.5, 24], b: [-3.5, 0, 9.2], land: true, col: '#9a7a34', sz: 0.16, seed: 3},
  {t0: 6.8, dur: 2.6, a: [-16, 6, 22], b: [9, 3.2, 7], land: false, col: '#56723a', sz: 0.17, seed: 4},
  {t0: 7.6, dur: 2.4, a: [-13, 7, 26], b: [11, 4, 9], land: false, col: '#7a4c26', sz: 0.18, seed: 5},
  {t0: 8.6, dur: 2.2, a: [-10, 5, 20], b: [8, 2.5, 5.5], land: false, col: '#4a6634', sz: 0.15, seed: 6},
  {t0: 9.3, dur: 2.8, a: [-18, 8, 30], b: [12, 3, 10], land: false, col: '#8d6030', sz: 0.18, seed: 7},
  {t0: 10.2, dur: 2.5, a: [-14, 6, 23], b: [10, 3.5, 8], land: false, col: '#5c7840', sz: 0.16, seed: 8},
];
function gleafPos(L: GLeaf, t: number) {
  const u = clamp((t - L.t0) / L.dur), v = 1 - u, s = L.seed;
  return {u, X: lerp(L.a[0], L.b[0], u) + 0.6 * Math.sin(u * 7 + s) * v, Y: L.a[1] + (L.b[1] - L.a[1]) * Math.pow(u, L.land ? 1.5 : 1) + 0.35 * Math.sin(u * 11 + s * 2) * v, Z: lerp(L.a[2], L.b[2], u)};
}
function leafShape(g: C2, len: number, col: string, flip: number) {
  g.scale(1, Math.max(0.14, Math.abs(flip)));
  g.fillStyle = flip < 0 ? mixC(col, '#c8c8b0', 0.25) : col; g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -len * 0.5, len, 0); g.quadraticCurveTo(0, len * 0.5, -len, 0); g.fill();
  g.strokeStyle = 'rgba(30,22,12,0.5)'; g.lineWidth = Math.max(0.5, len * 0.06); g.beginPath(); g.moveTo(-len * 1.15, 0); g.lineTo(len, 0); g.stroke();
  g.strokeStyle = 'rgba(214,226,230,0.5)'; g.beginPath(); g.moveTo(-len * 0.6, -len * 0.22); g.quadraticCurveTo(0, -len * 0.4, len * 0.6, -len * 0.18); g.stroke();
}
function flyingLeaf(g: C2, cam: Cam, t: number, L: GLeaf) {
  const P = gleafPos(L, t); if (P.u <= 0 || P.u >= 1) return;
  const q = proj(cam, P.X, P.Y, P.Z); if (!q) return;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = Math.min(1, P.u / 0.08);
  if (P.Z < 7) g.filter = `blur(${((7 - P.Z) * 0.5).toFixed(1)}px)`;
  g.translate(q.x, q.y); g.rotate(L.seed + t * (2.6 + (L.seed % 3))); leafShape(g, L.sz * q.k, L.col, Math.cos(t * (4.5 + L.seed * 0.7) + L.seed));
  g.restore();
}
function landedLeaves(g: C2, cam: Cam, t: number) {
  for (const L of GLEAF) { if (!L.land || t < L.t0 + L.dur) continue;
    const tl = t - L.t0 - L.dur, X = L.b[0] + 0.02 * tl, q = proj(cam, X, 0, L.b[2]); if (!q) continue;
    const fs = Math.min(0.6, cam.h / (L.b[2] - cam.dz)), hx2 = Math.min(RW - 1, Math.max(0, (q.x * RS) | 0)), hy2 = Math.min(RH - 1, Math.max(0, (q.y * RS) | 0)), lift = DY ? -DY[hy2 * RW + hx2] / RS * 0.9 : 0;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.translate(q.x, q.y + lift + 0.003 * q.k * Math.sin(t * 1.7 + L.seed)); g.scale(1, fs); g.rotate(L.seed * 1.3 + 0.08 * Math.sin(t * 0.6 + L.seed));
    leafShape(g, L.sz * q.k, mixC(L.col, '#2a2a22', 0.25), 1); g.restore(); }
}

function lanternFire(g: C2, cam: Cam, t: number, f: number) {
  const p = proj(cam, LANT.X, LANT.fireY, LANT.Z - LANT.front); if (!p) return;
  const k = p.k * LS, ww = 0.06 * k, wh = 0.075 * k;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const ig = g.createRadialGradient(p.x, p.y + wh * 0.3, 0, p.x, p.y, wh * 1.6); ig.addColorStop(0, `rgba(255,190,96,${f})`); ig.addColorStop(0.6, `rgba(214,104,34,${0.85 * f})`); ig.addColorStop(1, 'rgba(70,32,12,0.9)');
  g.fillStyle = ig; g.fillRect(p.x - ww, p.y - wh, ww * 2, wh * 2);
  g.globalCompositeOperation = 'screen';
  const og = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.5 * k); og.addColorStop(0, `rgba(255,176,96,${0.45 * f})`); og.addColorStop(1, 'rgba(255,176,96,0)');
  g.fillStyle = og; g.fillRect(p.x - k, p.y - k, 2 * k, 2 * k);
  g.restore();
}
export const flick = (t: number) => 0.84 + 0.08 * Math.sin(t * 11.3) + 0.05 * Math.sin(t * 23.1 + 1.3) + 0.08 * (hu(Math.floor(t * 9), 81) - 0.5);

function shoreLine(cam: Cam, os: number): V[] {
  const P: V[] = [];
  for (let X = -60; X <= 60; X += 0.5) { const p = proj(cam, X, 0, shoreZ(X)); if (p) P.push([p.x * os, p.y * os]); }
  return P;
}
// the pond: mirror everything into a half-res buffer, then resample it through the ripple displacement map
function water(g: C2, S: Pond, cam: Cam, t: number, rings: Ring[], O: PondOpts, f: number, trees: boolean) {
  const R = buf('refl', RW, RH), rk = R.getContext('2d')!;
  rk.setTransform(1, 0, 0, 1, 0, 0); rk.globalCompositeOperation = 'source-over'; rk.globalAlpha = 1; rk.filter = 'none';
  rk.fillStyle = HZ; rk.fillRect(0, 0, RW, RH);
  const FL = O.flip ?? {}, fk = (v?: number) => { FLIPK.k = v ?? 1; };
  fk(FL.sky); setXf(rk, cam, 1e4, RS, REST.cy); rk.drawImage(S.sky, 0, -TOPM);
  fk(FL.ridge); for (const s of S.flats) { setXf(rk, cam, s.Z, RS, groundY(s.Z)); rk.drawImage(s.c, s.x, s.y); }
  fk(FL.tree);
  const stand: {Z: number; d: () => void}[] = [];
  if (trees) for (const tr of S.trees) stand.push({Z: tr.Z, d: () => { setWindField(treeWind); setXf(rk, cam, tr.Z, RS, groundY(tr.Z)); rk.translate(M, 0); drawTree(rk, tr.T, t, 0, 0); setWindField(null); }});
  for (const s of S.bank) stand.push({Z: s.Z, d: () => { setXf(rk, cam, s.Z, RS, groundY(s.Z)); rk.drawImage(s.c, s.x, s.y); }});
  stand.push({Z: S.lantern.Z, d: () => { fk(FL.lantern); setXf(rk, cam, S.lantern.Z, RS, groundY(S.lantern.Z)); rk.drawImage(S.lantern.c, S.lantern.x, S.lantern.y); fk(FL.tree); }});
  for (const s of S.rocks) stand.push({Z: s.Z, d: () => { setXf(rk, cam, s.Z, RS, groundY(s.Z)); rk.drawImage(s.c, s.x, s.y); }});
  stand.sort((a, b) => b.Z - a.Z).forEach((s) => s.d());
  FLIPK.k = 1;
  rk.setTransform(1, 0, 0, 1, 0, 0);
  // the lantern flame in the water: the mirrored flame and a long warm streak (the water breaks it up)
  { const p = (FL.lantern ?? 1) > 0.9 ? proj(cam, LANT.X, -LANT.fireY, LANT.Z - LANT.front) : null; if (p) {
    const x = p.x * RS, y = p.y * RS, k = p.k * RS;
    rk.globalCompositeOperation = 'screen';
    const sg = rk.createRadialGradient(0, 0, 0, 0, 0, 1); sg.addColorStop(0, `rgba(255,168,60,${f})`); sg.addColorStop(0.4, `rgba(236,124,40,${0.6 * f})`); sg.addColorStop(1, 'rgba(230,130,60,0)');
    rk.save(); rk.translate(x, y + 2.8 * k); rk.scale(0.15 * k, 3.9 * k); rk.fillStyle = sg; rk.beginPath(); rk.arc(0, 0, 1, 0, Math.PI * 2); rk.fill(); rk.restore();
    rk.fillStyle = `rgba(255,220,160,${0.9 * f})`; rk.beginPath(); rk.ellipse(x, y, 0.03 * k, 0.05 * k, 0, 0, Math.PI * 2); rk.fill();
    rk.globalCompositeOperation = 'source-over'; } }
  // the shore's own dark band just under the water line (the bank stands a little proud of the water)
  { const P = shoreLine(cam, RS), Q: V[] = []; for (let X = 60; X >= -60; X -= 0.5) { const p = proj(cam, X, -0.1, shoreZ(X)); if (p) Q.push([p.x * RS, p.y * RS]); }
    rk.fillStyle = 'rgba(20,26,22,0.38)'; poly(rk, [...P, ...Q]); rk.fill(); }
  // displacement: every ring is a travelling crest + trough that pushes the mirror outward then inward
  const P = shoreLine(cam, RS); let y0 = RH; for (const p of P) if (p[0] > -20 && p[0] < RW + 20) y0 = Math.min(y0, Math.floor(p[1]));
  y0 = Math.max(0, y0 - 2);
  if (!DX) { DX = new Float32Array(RW * RH); DY = new Float32Array(RW * RH); }
  const dx = DX!, dy = DY!;
  dx.fill(0, y0 * RW); dy.fill(0, y0 * RW);
  if (O.warp) for (const rg of rings) for (let j = 0; j < 2; j++) {
    const q = ringGeom(cam, rg.X, rg.Z, rg.age, rg.s, rg.seed, j); if (!q) continue;
    const cx = q.x * RS, cy = q.y * RS, rad = q.rad * RS, fs = Math.max(0.06, q.fs), w = Math.max(2.4, 2 + rad * 0.28), A = Math.min(26, 3.5 + rad * 0.48) * Math.sqrt(q.al) * (j ? 0.6 : 1) * RS;
    if (A < 0.05) continue;
    const Rr = rad + 2.6 * w, xa = Math.max(0, Math.floor(cx - Rr)), xb = Math.min(RW - 1, Math.ceil(cx + Rr)), ya = Math.max(y0, Math.floor(cy - Rr * fs)), yb = Math.min(RH - 1, Math.ceil(cy + Rr * fs));
    for (let y = ya; y <= yb; y++) {
      const ny = (y - cy) / fs, row = y * RW;
      for (let x = xa; x <= xb; x++) {
        const nx = x - cx, rho = Math.sqrt(nx * nx + ny * ny), d = (rho - rad) / w; if (d > 2.6 || d < -2.6) continue;
        const m = A * d * Math.exp(-d * d) * 1.7 / (rho + 0.6);
        dx[row + x] += m * nx; dy[row + x] += m * ny * fs;
      }
    }
  }
  // read the mirror, resample it through the map (bilinear), with a faint rain-shimmer on every row
  { const SB = buf('reflSoft', RW, RH), sk = SB.getContext('2d')!; sk.setTransform(1, 0, 0, 1, 0, 0); sk.globalCompositeOperation = 'copy'; sk.filter = `blur(${(1.1 * RS).toFixed(2)}px)`; sk.drawImage(R, 0, 0); sk.filter = 'none';
    rk.globalCompositeOperation = 'copy'; rk.drawImage(SB, 0, 0); rk.globalCompositeOperation = 'source-over'; }
  const src = rk.getImageData(0, 0, RW, RH).data;
  // the gust on the water: per column, how much the gust is here now (it rolls in from the left)
  if (!GX || GX.length !== RW) GX = new Float32Array(RW);
  for (let x = 0; x < RW; x++) GX[x] = gustEnv(t - x / RW * 0.8 - 0.15);
  const gxs = GX;
  if (!OUT) OUT = rk.createImageData(RW, RH);
  const od = OUT.data;
  for (let y = y0; y < RH; y++) {
    const far = clamp(1 - (y - y0) / (240 * RS)), jit = (0.6 * Math.sin(y * 0.41 / RS + t * 3.1) * (0.4 + far) + 0.45 * Math.sin(y * 1.15 / RS - t * 4.7) * far) * RS, row = y * RW;
    const shA = O.shimmer === false ? 0 : (0.25 + 0.75 * (1 - far)) * RS * (0.85 + 0.5 * gustEnv(t)), p1 = y * 0.22 / RS - t * 2.4, p2 = y * 0.05 / RS + t * 0.45, kx = 0.018 / RS, kx2 = 0.0043 / RS;
    for (let x = 0; x < RW; x++) {
      const shm = shA * Math.sin(x * kx + p1 + 1.9 * Math.sin(x * kx2 + p2));
      let wv = 0; const gx = gxs[x];
      if (gx > 0.02) { const pt = 0.5 + 0.5 * Math.sin(x * 0.0035 / RS - t * 1.3 + 2.2 * Math.sin(y * 0.012 / RS + x * 0.0011 / RS + t * 0.4)); wv = gx * pt * pt * (0.8 + 2.6 * (1 - far)) * RS * Math.sin(x * 0.11 / RS + y * 0.42 / RS - t * 11); }
      let sx = x + dx[row + x] + jit + shm + wv, sy = y + dy[row + x] + shm * 0.3 + wv * 0.5;
      if (sx < 0) sx = 0; else if (sx > RW - 1.001) sx = RW - 1.001;
      if (sy < 0) sy = 0; else if (sy > RH - 1.001) sy = RH - 1.001;
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy, a = (iy * RW + ix) * 4, b = a + 4, c = a + RW * 4, e = c + 4, o = (row + x) * 4;
      for (let ch = 0; ch < 3; ch++) od[o + ch] = (src[a + ch] * (1 - fx) + src[b + ch] * fx) * (1 - fy) + (src[c + ch] * (1 - fx) + src[e + ch] * fx) * fy;
      od[o + 3] = 255;
    }
  }
  const WB = buf('water', RW, RH), wk = WB.getContext('2d')!;
  wk.setTransform(1, 0, 0, 1, 0, 0); wk.globalCompositeOperation = 'source-over'; wk.putImageData(OUT, 0, 0, 0, y0, RW, RH - y0);
  // the water is darker than what it mirrors (~20%) and a little teal-slate; deeper and darker toward the lens
  koi(wk, cam, t);
  if (O.tint !== false) { wk.globalCompositeOperation = 'multiply'; wk.fillStyle = 'rgb(160,182,186)'; wk.fillRect(0, y0, RW, RH - y0); }
  wk.globalCompositeOperation = 'source-over';
  if (O.tint !== false) { const dg = wk.createLinearGradient(0, y0, 0, RH); dg.addColorStop(0, 'rgba(14,26,30,0)'); dg.addColorStop(0.55, 'rgba(14,26,30,0.12)'); dg.addColorStop(1, 'rgba(10,20,24,0.34)');
  wk.fillStyle = dg; wk.fillRect(0, y0, RW, RH - y0); }
  if (gustEnv(t) > 0.02 || gustEnv(t - 0.8) > 0.02) {
    const MW = 240, MH = 90, GM = buf('gmask', MW, MH), gk = GM.getContext('2d')!, id = gk.createImageData(MW, MH);
    for (let j = 0; j < MH; j++) { const y = y0 + (j + 0.5) / MH * (RH - y0);
      for (let i = 0; i < MW; i++) { const x = (i + 0.5) / MW * RW, pt = 0.5 + 0.5 * Math.sin(x * 0.0035 / RS - t * 1.3 + 2.2 * Math.sin(y * 0.012 / RS + x * 0.0011 / RS + t * 0.4)), v = gxs[Math.min(RW - 1, x | 0)] * pt * pt, o = (j * MW + i) * 4;
        id.data[o] = 168; id.data[o + 1] = 182; id.data[o + 2] = 192; id.data[o + 3] = Math.min(255, v * 38); } }
    gk.putImageData(id, 0, 0);
    wk.save(); wk.globalCompositeOperation = 'screen'; wk.imageSmoothingEnabled = true; wk.drawImage(GM, 0, y0, RW, RH - y0); wk.restore();
  }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const SL = shoreLine(cam, 1); poly(g, [...SL, [W + 400, H + 10], [-400, H + 10]]); g.clip();
  g.drawImage(WB, 0, y0, RW, RH - y0, 0, y0 / RS, W, (RH - y0) / RS);
  g.restore();
}
function floats(g: C2, cam: Cam, t: number) {
  const dy = DY;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  FLOAT.forEach((F, i) => {
    const X = F.X + 0.012 * t * (1 + i * 0.3), p = proj(cam, X, 0, F.Z); if (!p) return;
    const fs = Math.min(0.6, cam.h / (F.Z - cam.dz)), hx2 = Math.min(RW - 1, Math.max(0, (p.x * RS) | 0)), hy2 = Math.min(RH - 1, Math.max(0, (p.y * RS) | 0));
    const lift = dy ? -dy[hy2 * RW + hx2] / RS * 0.9 : 0, bob = lift + 0.004 * p.k * Math.sin(t * 1.6 + i * 1.9), rot = F.a + 0.05 * Math.sin(t * 0.5 + i) + (dy ? dy[hy2 * RW + hx2] * 0.02 : 0);
    const rx = F.s * p.k, ry = rx * fs;
    g.save(); g.translate(p.x, p.y + bob);
    // a soft dark contact in the water
    { const cg = g.createRadialGradient(0, ry * 0.2, 0, 0, ry * 0.2, rx * 1.1); cg.addColorStop(0, 'rgba(8,14,14,0.22)'); cg.addColorStop(1, 'rgba(8,14,14,0)'); g.save(); g.scale(1, fs); g.fillStyle = cg; g.beginPath(); g.arc(0, ry * 0.2 / fs, rx * 1.1, 0, Math.PI * 2); g.fill(); g.restore(); }
    g.scale(1, fs); g.rotate(rot);
    if (F.pad) {
      const n = 0.32;                                               // the notch of a lily pad
      g.fillStyle = '#2b4530'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, rx, n, Math.PI * 2 - n * 0.2); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(70,100,70,0.6)'; g.lineWidth = Math.max(0.6, rx * 0.03); for (let v = 0; v < 7; v++) { const a = n + (Math.PI * 2 - n * 1.2) * v / 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * rx * 0.9, Math.sin(a) * rx * 0.9); g.stroke(); }
      g.strokeStyle = 'rgba(208,222,224,0.5)'; g.lineWidth = Math.max(0.8, rx * 0.05); g.beginPath(); g.arc(0, 0, rx * 0.96, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
      g.fillStyle = 'rgba(220,232,236,0.55)'; for (let b = 0; b < 3; b++) { g.beginPath(); g.arc(Math.cos(b * 2.1 + 1) * rx * 0.45, Math.sin(b * 2.1 + 1) * rx * 0.45, Math.max(0.8, rx * 0.06), 0, Math.PI * 2); g.fill(); }
    } else {
      g.fillStyle = i % 2 ? '#7a4a24' : '#8a6a2e'; g.beginPath(); g.moveTo(-rx, 0); g.quadraticCurveTo(0, -rx * 0.55, rx, 0); g.quadraticCurveTo(0, rx * 0.55, -rx, 0); g.fill();
      g.strokeStyle = 'rgba(40,24,12,0.6)'; g.lineWidth = Math.max(0.6, rx * 0.05); g.beginPath(); g.moveTo(-rx, 0); g.lineTo(rx, 0); g.stroke();
      g.strokeStyle = 'rgba(214,226,230,0.45)'; g.beginPath(); g.moveTo(-rx * 0.6, -rx * 0.25); g.quadraticCurveTo(0, -rx * 0.45, rx * 0.6, -rx * 0.2); g.stroke();
    }
    g.restore();
  });
  g.restore();
}
function clumps(g: C2, cam: Cam, t: number, L: Clump[], blur: number) {
  const os = blur ? 0.5 : 1, B = blur ? buf('clb', W / 2, H / 2) : null, k2 = B ? B.getContext('2d')! : g;
  if (B) { k2.setTransform(1, 0, 0, 1, 0, 0); k2.clearRect(0, 0, W / 2, H / 2); }
  const P = [new Path2D(), new Path2D(), new Path2D()], HL = new Path2D(), HD = new Path2D();
  for (const c of L) {
    const p = proj(cam, c.X, 0, c.Z); if (!p) continue;
    const k = p.k, lean = breeze(p.x, t, c.seed % 7);
    for (let i = 0; i < c.n; i++) {
      const u = hu(c.seed, i, 1), v = hu(c.seed, i, 2), w = hu(c.seed, i, 3), reed = c.reed && v > 0.35;
      const bx = p.x + (u - 0.5) * 0.3 * k, by = p.y + (v - 0.5) * 0.03 * k, hh = c.h * k * (reed ? 0.8 + 0.5 * w : 0.45 + 0.55 * w), splay = (u - 0.5) * (reed ? 0.4 : 1.2);
      const bend = splay * 0.5 + lean * (reed ? 0.4 : 0.55 + 0.7 * w) + 0.05 * Math.sin(t * (3.5 + 2 * v) + i * 1.7);
      const droop = Math.max(0, Math.abs(bend) - 0.45);
      const tx = bx + bend * hh * 0.7, ty = by - hh * (1 - 0.3 * Math.abs(bend)) + hh * 0.35 * droop, mx = bx + bend * hh * 0.2, my = by - hh * 0.6;
      const bw = Math.max(0.6, 0.006 * k * (reed ? 0.8 : 0.7 + 0.6 * v)), Q = P[Math.min(2, (w * 3) | 0)];
      Q.moveTo((bx - bw) * os, by * os); Q.quadraticCurveTo((mx - bw * 0.5) * os, my * os, tx * os, ty * os); Q.quadraticCurveTo((mx + bw * 0.5) * os, my * os, (bx + bw) * os, by * os); Q.closePath();
      if (w > 0.5) { HL.moveTo(mx * os, my * os); HL.quadraticCurveTo(((mx + tx) / 2) * os, ((my + ty) / 2 - hh * 0.04) * os, tx * os, ty * os); }
      if (reed && hu(c.seed, i, 9) < 0.25) { HD.moveTo((tx + bw * 1.6) * os, (ty + hh * 0.06) * os); HD.ellipse(tx * os, (ty + hh * 0.06) * os, bw * 1.6 * os, hh * 0.07 * os, Math.atan2(tx - mx, my - ty), 0, Math.PI * 2); }
    }
  }
  const cols = ['#111d14', '#1a2a1c', '#273c27'];
  k2.save(); if (!B) k2.setTransform(1, 0, 0, 1, 0, 0);
  P.forEach((Q, i) => { k2.fillStyle = cols[i]; k2.fill(Q); });
  k2.fillStyle = '#2e2118'; k2.fill(HD);
  k2.strokeStyle = 'rgba(190,206,210,0.3)'; k2.lineWidth = 0.8 * os; k2.stroke(HL);
  k2.restore();
  if (B) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = `blur(${blur}px)`; g.drawImage(B, 0, 0, W, H); g.filter = 'none'; g.restore(); }
}
let CURT: HTMLCanvasElement | null = null;
// background rain sheets drifting in soft waves across the far trees (clipped above the shore)
function curtains(g: C2, cam: Cam, t: number, amount: number) {
  if (!CURT) {
    CURT = mk(1024, 1024); const k = CURT.getContext('2d')!, r = rng(515), sl = AIR0 / RAIN.v;
    for (let i = 0; i < 2600; i++) { const x = r() * 1024, y = r() * 1024, l = 30 + r() * 90; k.strokeStyle = `rgba(222,230,234,${0.05 + r() * 0.08})`; k.lineWidth = 1 + r() * 1.4;
      for (const [ox, oy] of [[0, 0], [0, -1024], [-1024, 0], [1024, 0], [-1024, -1024], [1024, -1024]]) { k.beginPath(); k.moveTo(x + ox - l * sl, y + oy); k.lineTo(x + ox, y + oy + l); k.stroke(); } }
  }
  const p = proj(cam, 0, 0, 40)!, sc = p.k / 57, ys = proj(cam, 0, 0, shoreZ(0))!.y;
  const CB = buf('curt', W / 2, H / 2), ck = CB.getContext('2d')!;
  ck.setTransform(0.5, 0, 0, 0.5, 0, 0); ck.globalCompositeOperation = 'source-over'; ck.clearRect(0, 0, W, H);
  const fall = t * 520 * (RAIN.v / 6.4) * sc, yoff = fall % 1024, xoff = (fall * air(t) / RAIN.v) % 1024;
  ck.globalAlpha = Math.min(1, amount);
  for (let y = -1024 + yoff; y < ys; y += 1024) for (let x = -1024 + xoff; x < W; x += 1024) ck.drawImage(CURT, x, y);
  ck.globalAlpha = 1;
  const lg = ck.createLinearGradient(0, 0, W, 0);
  for (let i = 0; i <= 32; i++) { const x = i / 32, w1 = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (x * 2.1 - t * 0.05) + 1.2 * Math.sin(Math.PI * 2 * (x * 0.7 + t * 0.021))); lg.addColorStop(x, `rgba(0,0,0,${(0.12 + 0.8 * w1 * w1).toFixed(3)})`); }
  ck.globalCompositeOperation = 'destination-in'; ck.fillStyle = lg; ck.fillRect(0, 0, W, H);
  const vg = ck.createLinearGradient(0, ys - 40, 0, ys); vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(1, 'rgba(0,0,0,0)'); ck.fillStyle = vg; ck.fillRect(0, ys - 40, W, H);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.7; g.drawImage(CB, 0, 0, W, H); g.restore();
}
// slow, faint, cool mist lying low along the far shore and drifting over the water
function mist(g: C2, cam: Cam, t: number, Z: number, s: number, seed: number, hgt: number) {
  const p = proj(cam, 0, 0, Z); if (!p) return;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 8; i++) {
    const x = ((i / 8 + hu(i, seed, 71) * 0.12 + t * 0.005 * (1 + hu(i, seed, 72))) % 1.25 - 0.12) * W, y = p.y - p.k * hgt * (0.3 + 0.7 * hu(i, seed, 73)), al = (0.1 + 0.05 * Math.sin(t * 0.33 + i * 1.9)) * s;
    const mg = g.createRadialGradient(0, 0, 0, 0, 0, 1); mg.addColorStop(0, `rgba(176,190,200,${al})`); mg.addColorStop(1, 'rgba(176,190,200,0)');
    g.save(); g.translate(x, y); g.scale(W * 0.17, p.k * hgt * 0.9); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.restore();
}
function mistBand(g: C2, cam: Cam, t: number, Z: number, a: number, hgt: number, seed: number) {
  const p = proj(cam, 0, 0, Z); if (!p) return;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const lg = g.createLinearGradient(0, p.y - hgt * p.k, 0, p.y + 0.3 * p.k); lg.addColorStop(0, 'rgba(168,182,194,0)'); lg.addColorStop(0.7, `rgba(168,182,194,${a * 0.7})`); lg.addColorStop(1, `rgba(168,182,194,${a * 0.4})`);
  g.fillStyle = lg; g.fillRect(0, p.y - hgt * p.k, W, (hgt + 0.3) * p.k);
  for (let i = 0; i < 12; i++) {
    const x = ((i / 12 + hu(i, seed, 74) * 0.1 + t * 0.006 * (1 + hu(i, seed, 75))) % 1.2 - 0.1) * W, y = p.y - hgt * p.k * (0.2 + 0.4 * hu(i, seed, 76)), al = a * (0.7 + 0.3 * Math.sin(t * 0.3 + i * 2.1));
    const mg = g.createRadialGradient(0, 0, 0, 0, 0, 1); mg.addColorStop(0, `rgba(176,190,202,${al})`); mg.addColorStop(1, 'rgba(176,190,202,0)');
    g.save(); g.translate(x, y); g.scale(W * 0.16, hgt * p.k * 0.5); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.restore();
}
// cool blue-grey low mist following the curved far shore, drifting slowly to the right
function shoreMist(g: C2, cam: Cam, t: number) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 34; i++) {
    const X = ((i * 1.9 + t * 0.12 + hu(i, 81) * 1.2) % 64) - 32, Z = shoreZ(X) + 0.2, p = proj(cam, X, 0.22, Z); if (!p) continue;
    const al = 0.2 + 0.08 * Math.sin(t * 0.37 + i * 1.7);
    const mg = g.createRadialGradient(0, 0, 0, 0, 0, 1); mg.addColorStop(0, `rgba(170,186,198,${al})`); mg.addColorStop(1, 'rgba(170,186,198,0)');
    g.save(); g.translate(p.x, p.y); g.scale((2.6 + 1.4 * hu(i, 82)) * p.k, (0.32 + 0.12 * hu(i, 83)) * p.k); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.restore();
}
let BRANCH: HTMLCanvasElement | null = null;
const branchAng = (t: number) => 0.012 * Math.sin(t * 0.8) + gustEnv(t - 0.05) * (0.07 + 0.012 * Math.sin(t * 7.3));
function fgBranch(g: C2, t: number) {
  if (!BRANCH) {
    const S = mk(1000, 640), k = S.getContext('2d')!, r = rng(3131);
    const pts: [number, number][] = [[-60, -40], [180, 60], [420, 120], [640, 150], [820, 210]];
    k.strokeStyle = '#0c120d'; k.lineCap = 'round';
    for (let i = 0; i < pts.length - 1; i++) { k.lineWidth = 34 - i * 7; k.beginPath(); k.moveTo(pts[i][0], pts[i][1]); k.lineTo(pts[i + 1][0], pts[i + 1][1]); k.stroke(); }
    const twigs: [number, number, number][] = [];
    for (let i = 0; i < 9; i++) { const s = 0.15 + r() * 0.8, j = Math.min(3, Math.floor(s * 4)), u = s * 4 - j, x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u, a = 0.5 + r() * 1.1, L = 60 + r() * 110;
      k.lineWidth = 7; k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); k.stroke(); twigs.push([x + Math.cos(a) * L, y + Math.sin(a) * L, a]); }
    for (const [x, y, a] of [...twigs, ...pts.slice(2).map((p) => [p[0], p[1], 0.7] as [number, number, number])]) for (let j = 0; j < 7; j++) {
      const la = a + (r() - 0.5) * 2.2, L = 46 + r() * 40, lx = x + (r() - 0.5) * 40, ly = y + (r() - 0.5) * 30;
      k.save(); k.translate(lx, ly); k.rotate(la); k.fillStyle = r() < 0.5 ? '#0f1a12' : '#15241a';
      k.beginPath(); k.moveTo(0, 0); k.bezierCurveTo(L * 0.4, -L * 0.28, L * 0.85, -L * 0.12, L, 0); k.bezierCurveTo(L * 0.85, L * 0.14, L * 0.4, L * 0.3, 0, 0); k.fill();
      k.strokeStyle = 'rgba(150,170,176,0.3)'; k.lineWidth = 2; k.beginPath(); k.moveTo(L * 0.15, -L * 0.15); k.quadraticCurveTo(L * 0.5, -L * 0.26, L * 0.9, -L * 0.06); k.stroke();
      k.restore();
    }
    BRANCH = mk(1000, 640); const bk = BRANCH.getContext('2d')!; bk.filter = 'blur(11px)'; bk.drawImage(S, 0, 0); bk.filter = 'none';
  }
  const ang = branchAng(t);
  g.save(); vt(g); g.translate(-30, -24); g.rotate(ang); g.scale(0.52, 0.52); g.globalAlpha = 0.97; g.drawImage(BRANCH, 0, 0); g.restore();
}
function fgGrass(g: C2, t: number) {
  const B = buf('fgg', W / 2, H / 2), bk = B.getContext('2d')!;
  bk.setTransform(0.5, 0, 0, 0.5, 0, 0); bk.globalCompositeOperation = 'source-over'; bk.clearRect(0, 0, W, H);
  const P = [new Path2D(), new Path2D()], RIM = new Path2D();
  for (let i = 0; i < 70; i++) {
    const u = hu(i, 91), side = u < 0.5 ? u / 0.5 * 0.2 : 0.8 + (u - 0.5) / 0.5 * 0.2;
    const bx = side * W, by = H + 30, hh = 110 + 230 * hu(i, 92), w = 3 + 5 * hu(i, 93);
    const lean = 0.14 + 0.07 * Math.sin(t * 1.1 + bx * 0.003) + 0.62 * gustEnv(t - bx / W * 0.8 - 0.2), bend = (hu(i, 94) - 0.5) * 0.8 + lean;
    const tx = bx + bend * hh * 0.7, ty = by - hh * (1 - 0.3 * Math.abs(bend)), mx = bx + bend * hh * 0.18, my = by - hh * 0.6;
    const Q = P[hu(i, 95) < 0.5 ? 0 : 1];
    Q.moveTo(bx - w, by); Q.quadraticCurveTo(mx - w * 0.5, my, tx, ty); Q.quadraticCurveTo(mx + w * 0.5, my, bx + w, by); Q.closePath();
    RIM.moveTo(mx - w * 0.3, my); RIM.quadraticCurveTo((mx + tx) / 2 - w * 0.2, (my + ty) / 2, tx, ty);
  }
  bk.fillStyle = 'rgba(12,20,14,0.96)'; bk.fill(P[0]); bk.fillStyle = 'rgba(20,32,22,0.96)'; bk.fill(P[1]);
  bk.strokeStyle = 'rgba(150,170,172,0.35)'; bk.lineWidth = 2.5; bk.stroke(RIM);
  g.save(); vt(g); g.filter = 'blur(6px)'; g.drawImage(B, 0, 0, W, H); g.filter = 'none'; g.restore();
}
let GRAIN: HTMLCanvasElement | null = null;
function post(g: C2, cam: Cam, t: number, f: number) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  // a warm humid bloom only around the flame and its streak in the water
  const p = proj(cam, LANT.X, LANT.fireY, LANT.Z - LANT.front), q = proj(cam, LANT.X, -LANT.fireY, LANT.Z - LANT.front);
  if (p) { const bg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 1.6 * p.k); bg.addColorStop(0, `rgba(255,170,90,${0.3 * f})`); bg.addColorStop(0.35, `rgba(240,140,70,${0.1 * f})`); bg.addColorStop(1, 'rgba(240,140,70,0)'); g.fillStyle = bg; g.fillRect(p.x - 2 * p.k, p.y - 2 * p.k, 4 * p.k, 4 * p.k); }
  if (q) { const bg = g.createRadialGradient(0, 0, 0, 0, 0, 1); bg.addColorStop(0, `rgba(255,160,80,${0.16 * f})`); bg.addColorStop(1, 'rgba(255,160,80,0)'); g.save(); g.translate(q.x, q.y + 1.8 * q.k); g.scale(0.6 * q.k, 3.2 * q.k); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore(); }
  g.globalCompositeOperation = 'source-over';
  const vg = g.createRadialGradient(W / 2, H * 0.48, H * 0.45, W / 2, H * 0.48, H * 1.05); vg.addColorStop(0, 'rgba(8,12,16,0)'); vg.addColorStop(1, 'rgba(8,12,16,0.32)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  if (!GRAIN) { GRAIN = mk(256, 256); const k = GRAIN.getContext('2d')!, id = k.createImageData(256, 256), r = rng(99); for (let i = 0; i < id.data.length; i += 4) { const v = (r() * 255) | 0; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } k.putImageData(id, 0, 0); }
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.02;
  const ox = (hu(Math.floor(t * 30), 5) * 256) | 0, oy = (hu(Math.floor(t * 30), 6) * 256) | 0;
  for (let y = -oy; y < H; y += 256) for (let x = -ox; x < W; x += 256) g.drawImage(GRAIN, x, y);
  g.restore();
}

export function compositePond(out: HTMLCanvasElement, S: Pond, t: number, O0: PondOpts = POND_DEFAULT) {
  let O = O0;
  if (O.knob) { const k = ease((t - O.knob.t1) / Math.max(0.01, O.knob.t2 - O.knob.t1)), v0 = O.knob.key === 'ring' ? O.ring ?? RING.size : O.amount; O = {...O, [O.knob.key]: v0 + (O.knob.to - v0) * k}; }
  const base = camAt(O.lock ?? t), V = O.view, ls = V ? V.s : 1, ox = V ? (V.ox / 100) * W : 0, oy = V ? (V.oy / 100) * H : 0;
  const cam: Cam = V ? {...base, f: base.f * ls, cx: ox + (base.cx - ox) * ls, cy: oy + (base.cy - oy) * ls} : base;
  VIEW = [ls, ox - ox * ls, oy - oy * ls]; LENS.s = ls;
  const g = out.getContext('2d')!, R: Rain = rainFor(O), f = flick(t), ring0 = RING.size;
  const on = (L: PondLayer) => !O.only || O.only.includes(L);
  if (O.ring) RING.size = O.ring;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  if (O.only) g.clearRect(0, 0, W, H);
  // sky, ridges, far tree rows, the ground (bank + corners)
  if (on('sky')) { setXf(g, cam, 1e4); g.drawImage(S.sky, 0, -TOPM); }
  // landings: rings on the water (all warp the mirror, some are drawn crisp), splash crowns on the near water
  const rings: Ring[] = [], hits: {X: number; Z: number; age: number; seed: number; s?: number}[] = [];
  eachLanding(R, cam, t, (X, Z, age, kind, seed) => { if (kind !== 2) return; rings.push({X, Z, age, s: 1, seed, crisp: hu(seed, 31) < 0.45}); if (age < SPLASH_T && Z < 34) hits.push({X, Z, age, seed}); });
  pondRings(t, O.amount, (X, Z, age, seed) => { rings.push({X, Z, age, s: 1, seed, crisp: hu(seed, 32) < 0.6}); if (age < SPLASH_T && Z < 30 && hu(seed, 33) < 0.7) hits.push({X, Z, age, seed}); });
  // the branch drips' landings (collected on a scratch canvas; the drops themselves are drawn later at their depth)
  const sc = buf('scratch', 4, 4).getContext('2d')!;
  const DR = dripsAt(base, t);
  drawDrips(sc, cam, DR, t, SPL, 9, (X, Z, age, seed) => { rings.push({X, Z, age, s: 4.6, seed, crisp: true}); if (age > 0.12) rings.push({X, Z, age: age - 0.12, s: 3.4, seed: seed + 1, crisp: true}); if (age > 0.26) rings.push({X, Z, age: age - 0.26, s: 2.3, seed: seed + 2, crisp: true}); if (age < SPLASH_T * 1.8) hits.push({X, Z, age: age / 1.8, seed, s: 5.5}); });
  koiWake(t, (X, Z, age, seed) => rings.push({X, Z, age, s: 0.45, seed, crisp: false}));
  for (const L of GLEAF) if (L.land) { const a = t - L.t0 - L.dur; if (a >= 0 && a < 0.75) { rings.push({X: L.b[0], Z: L.b[2], age: a, s: 1.3, seed: 700 + L.seed, crisp: true}); if (a > 0.16) rings.push({X: L.b[0], Z: L.b[2], age: a - 0.16, s: 1, seed: 701 + L.seed, crisp: true}); } }
  const items: (Item & {L?: PondLayer})[] = [];
  for (const s of S.flats) items.push({L: s.Z >= 90 ? 'ridge' : 'conifers', key: s.Z, draw: () => { setXf(g, cam, s.Z); g.drawImage(s.c, s.x, s.y); }});
  items.push({L: 'conifers', key: 45, draw: () => curtains(g, cam, t, O.amount)});
  items.push({L: 'water', key: 1e3 - 3, draw: () => { drawRows(g, cam, S.land, REST.cy - 2, H, 4); }});
  items.push({L: 'water', key: 1e3 - 1, draw: () => {
    water(g, S, cam, t, rings, O, f, true);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
    for (const r of rings) if (r.crisp && r.Z < 36) ringAt(g, cam, r.X, r.Z, r.age, r.s, r.seed, HI, LO);
    for (const h of hits) splashAt(g, cam, h.X, h.Z, h.age, h.s ?? 2.0, h.seed, h.s ? [236, 242, 246] : SPL);
    floats(g, cam, t); landedLeaves(g, cam, t);
  }});
  for (const tr of S.trees) items.push({L: 'grove', key: tr.Z, draw: () => { setWindField(treeWind); setXf(g, cam, tr.Z); g.translate(M, 0); drawTree(g, tr.T, t, 0, 0); setWindField(null); }});
  for (const s of S.bank) items.push({L: 'grove', key: s.Z, draw: () => { setXf(g, cam, s.Z); g.drawImage(s.c, s.x, s.y); }});
  items.push({L: 'grove', key: S.lantern.Z, draw: () => { setXf(g, cam, S.lantern.Z); g.drawImage(S.lantern.c, S.lantern.x, S.lantern.y); lanternFire(g, cam, t, f); }});
  items.push({L: 'grove', key: shoreZ(0) - 0.5, draw: () => mist(g, cam, t, shoreZ(0), 1, 1, 1.3)});
  items.push({L: 'near', key: 14, draw: () => mist(g, cam, t, 14, 0.65, 2, 0.55)});
  items.push({L: 'grove', key: 22, draw: () => mist(g, cam, t, 22, 0.7, 4, 0.7)});
  items.push({L: 'near', key: 9.5, draw: () => mist(g, cam, t, 9.5, 0.5, 5, 0.45)});
  items.push({L: 'near', key: 6.6, draw: () => mist(g, cam, t, 6.6, 0.38, 6, 0.4)});
  items.push({L: 'conifers', key: 41.5, draw: () => mistBand(g, cam, t, 41.5, 0.42, 4.5, 3)});
  items.push({L: 'grove', key: 19.8, draw: () => shoreMist(g, cam, t)});
  for (const L of GLEAF) { const P = gleafPos(L, t); if (P.u > 0 && P.u < 1) items.push({L: 'near', key: P.Z, draw: () => flyingLeaf(g, cam, t, L)}); }
  for (const s of S.rocks) items.push({L: 'near', key: s.Z, draw: () => { setXf(g, cam, s.Z); g.drawImage(s.c, s.x, s.y); }});
  R.bands.forEach((B, bi) => items.push({L: 'rain', key: (B.z0 + B.z1) / 2, draw: () => drawBand(g, R, cam, bi, t)}));
  // grass/reeds on the near corners in 1 m slices; the nearest are out of focus
  const sl: Clump[][] = []; for (const c of CLUMPS) (sl[Math.floor(c.Z)] ??= []).push(c);
  sl.forEach((L, i) => L && items.push({L: 'near', key: i + 0.5, draw: () => clumps(g, cam, t, L, i < 5 ? 2.2 : 0)}));
  items.push({L: 'near', key: 11, draw: () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    drawDrips(g, cam, DR, t, [236, 242, 246], 9);
  }});
  items.push({L: 'near', key: 0.9, draw: () => fgGrass(g, t)});
  items.push({L: 'near', key: 0.8, draw: () => fgBranch(g, t)});
  items.sort((a, b) => b.key - a.key);
  for (const it of items) if (!it.L || on(it.L)) it.draw();
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  if (O.post && !O.only) post(g, cam, t, f);
  RING.size = ring0; VIEW = [1, 0, 0]; LENS.s = 1;
}
