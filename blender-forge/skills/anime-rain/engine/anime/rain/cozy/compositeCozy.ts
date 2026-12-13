// Frame compositor for "Rainy Engawa". Back to front, every item at its depth:
//   sky -> wet ground (rows) -> reflections in puddles + wet sheen -> ripples and splashes -> far ridges ->
//   rain bands interleaved with the layers by depth (treeline, house, fence, trees, lantern, hydrangeas) ->
//   eave drips, the wind chime, tea steam -> the out-of-focus foreground -> near rain (soft) -> grade.
// One camera (cam.ts) moves everything: a slow push-in with a small truck left.
import {W, H, M, REST, Cam, proj, setXf, drawAt, drawRows, drawCols, groundY} from '../cam';
import {Rain, drawBand, eachLanding, ringAt, ringGeom, splashAt, drawDrips, Drip, hu, RING_T, SPLASH_T} from '../rain';
import {Cozy, Sprite, HOUSE, CHIME, POSTS, bayGlow, PUDDLES, STONES, BOULDERS, LANTERN, boulderTop, roofCull, landKind, mk, rng} from './paintCozy';
import {drawTree} from '../../hillside/trees';
import {setWindField} from '../../hillside/wind';

type C2 = CanvasRenderingContext2D;
export const SEC = 20;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };

export function camAt(t: number): Cam {
  const u = ease(t / SEC);
  return {...REST, dz: 0.5 * u, dx: -0.18 * u};
}
// the air: a soft breeze, one stronger breath around 9-12 s (the rain leans, the chime swings)
function gustEnv(t: number) { const u = t - 8.6; return u < 0 ? 0 : u < 1.4 ? ease(u / 1.4) : Math.exp(-(u - 1.4) / 1.9); }
export const AIR0 = 1.12;                                    // m/s: 1.12 / 4.8 -> ~13 degrees of lean
export const air = (t: number) => AIR0 + 0.1 * Math.sin(t * 0.37 + 1) + 0.22 * gustEnv(t);
const treeWind = (x: number, t: number) => 0.12 + 0.05 * Math.sin(t * 0.6 - x * 0.002) + 0.45 * gustEnv(t - x / W * 0.6);

export type CozyOpts = {amount: number; wet: number; refl: boolean; land: boolean; drips: boolean; post: boolean; curtains: boolean; solo?: number};
export const COZY_DEFAULT: CozyOpts = {amount: 1, wet: 1, refl: true, land: true, drips: true, post: true, curtains: true};

export const RAIN: Rain = {
  // a light, steady rain: slower drops, translucent cool grey (15-35%), warmed where they pass through the lamp light
  seed: 17, amount: 1, v: 4.8, shutter: 1 / 24, size: 1, air, col: [176, 188, 196], colW: [222, 190, 148],
  warm: (X, Y, Z) => (X > 0.55 && Y < 2.7 && Z > 1.6 && Z < 22) || (X - LANTERN.X) ** 2 + (Y - LANTERN.fireY) ** 2 + (Z - LANTERN.Z) ** 2 < 1.6,
  bands: [
    {z0: 40, z1: 120, n: 1900, a: 0.12, w: 0.75},
    {z0: 26, z1: 40, n: 950, a: 0.15, w: 0.85},
    {z0: 19, z1: 26, n: 650, a: 0.18, w: 0.95, splash: true},
    {z0: 12, z1: 19, n: 650, a: 0.21, w: 1.05, splash: true},
    {z0: 7.5, z1: 12, n: 470, a: 0.24, w: 1.2, splash: true},
    {z0: 4.2, z1: 7.5, n: 340, a: 0.27, w: 1.45, splash: true},
    {z0: 2.3, z1: 4.2, n: 190, a: 0.28, w: 1.8, splash: true},
    {z0: 1.0, z1: 2.3, n: 34, a: 0.22, w: 4.5, soft: true, vm: 1.4, sm: 1.9},   // near the lens: sparse, fast, blurred
  ],
  cull: (X, Y, Z) => roofCull(X, Y, Z),
  land: landKind,
};

// eave drips: beads along the eave edge letting go; three low spots pour a steady trickle
const DRIPS: Drip[] = [];
{
  const r = rng(303);
  for (let z = HOUSE.z0 + 0.15; z < HOUSE.z1; z += 0.22 + r() * 0.22) {
    const stream = [6.2, 11.9, 17.6].some((s) => Math.abs(s - z) < 0.12) ? 1 : 0;
    DRIPS.push({X: HOUSE.eave - 0.015, Y: HOUSE.eaveY - 0.01, Z: z, per: 0.5 + r() * 0.9, ph: r(), stream});
  }
  for (const s of [6.2, 11.9, 17.6]) DRIPS.push({X: HOUSE.eave - 0.015, Y: HOUSE.eaveY - 0.01, Z: s, per: 1, ph: 0, stream: 1});
}

const BUF: Record<string, HTMLCanvasElement> = {};
const buf = (k: string, w = W, h = H) => { let b = BUF[k]; if (!b) { b = mk(w, h); BUF[k] = b; } return b; };
const HI: [number, number, number] = [220, 232, 236], LO: [number, number, number] = [12, 18, 20], SPL: [number, number, number] = [222, 232, 236], SPL2: [number, number, number] = [240, 246, 248];

type Item = {key: number; draw: () => void};

export function compositeCozy(out: HTMLCanvasElement, S: Cozy, t: number, O: CozyOpts = COZY_DEFAULT) {
  const g = out.getContext('2d')!, cam = camAt(t), R: Rain = {...RAIN, amount: O.amount};
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  g.fillStyle = '#9fb0ae'; g.fillRect(0, 0, W, H);
  const items: Item[] = [];
  const spr = (s: Sprite, key = s.Z) => items.push({key, draw: () => { setXf(g, cam, s.Z); g.drawImage(s.c, s.x, s.y); if (s.bob && O.land) bobs(g, s, t, O.amount); }});
  // 1. sky
  drawAt(g, cam, S.sky, 1e4);
  // 2. the wet ground, row by row
  drawRows(g, cam, S.ground);
  if (O.wet < 1) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen'; g.fillStyle = `rgba(150,140,118,${0.42 * (1 - O.wet)})`; g.fillRect(0, REST.cy - 2, W, H); g.globalCompositeOperation = 'source-over'; }
  // landings this frame: rings on water (they also warp the reflections), splashes on ground, stones and rocks
  const rings: {X: number; Z: number; age: number; seed: number; s: number}[] = [], hits: {X: number; Z: number; age: number; seed: number; kind: number}[] = [];
  if (O.land) {
    eachLanding(R, cam, t, (X, Z, age, kind, seed) => { if (kind === 2 && !onStone(X, Z)) rings.push({X, Z, age, seed, s: 1}); if (age < SPLASH_T) hits.push({X, Z, age, seed, kind}); });
    puddleRain(t, O.amount, (X, Z, age, seed) => { if (!onStone(X, Z)) rings.push({X, Z, age, seed, s: 1.05}); if (age < SPLASH_T) hits.push({X, Z, age, seed, kind: 2}); });
  }
  // 3. reflections: everything above the ground mirrored in the wet ground, kept only where it is wet
  if (O.refl) reflections(g, S, cam, t, O, rings);
  // 4. landings: ripples on the puddles and the drip trench, splash crowns on the ground
  if (O.land) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
    if (O.wet > 0.5) for (const r of rings) ringAt(g, cam, r.X, r.Z, r.age, r.s, r.seed, HI, LO);
    for (const h of hits) {
      // white crowns, 2-3 frames: small on water, bigger and brighter off hard stone and rock
      const Y = h.kind === 3 ? 0.09 : h.kind === 4 ? boulderTop(h.X, h.Z) : 0, sc = h.kind === 2 ? 0.7 : h.kind >= 3 ? 1.35 : 1;
      splashAt(g, cam, h.X, h.Z, h.age, sc, h.seed, h.kind >= 3 ? SPL2 : SPL, Y);
    }
    lowMist(g, cam, t, O.amount);
  }
  lanternPool(g, cam, t);
  // 5. the layers and the rain, by depth
  S.far.forEach((s) => spr(s, s.Z));
  S.sprites.forEach((s) => spr(s, s.key ?? s.Z));
  R.bands.forEach((B, bi) => items.push({key: (B.z0 + B.z1) / 2, draw: () => drawBand(g, R, cam, bi, t)}));
  items.push({key: 26.5, draw: () => house(g, S, cam)});
  if (O.curtains) { items.push({key: 22, draw: () => curtains(g, cam, t, O.amount)}); items.push({key: 20.2, draw: () => bgMist(g, cam, t)}); }
  for (const tr of S.trees) items.push({key: tr.Z, draw: () => {
    setWindField(treeWind); setXf(g, cam, tr.Z); g.translate(M, 0); drawTree(g, tr.T, t, 0, 0); setWindField(null);
  }});
  if (O.drips) {
    // eave drips grouped in depth slices so the veranda hydrangeas cover the ones behind them
    const slices: Drip[][] = [];
    for (const d of DRIPS) { const k = Math.min(9, Math.floor(d.Z / 2.6)); (slices[k] ??= []).push(d); }
    slices.forEach((D, k) => D && items.push({key: (k + 0.5) * 2.6, draw: () => {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
      drawDrips(g, cam, D, t, [222, 232, 238], 1, (X, Z, age, seed) => {
        if (age < 0.13) splashAt(g, cam, X - 0.03 * hu(seed, 4), Z, age, 0.75, seed, SPL);
        if (age < RING_T) ringAt(g, cam, X + 0.05 * (hu(seed, 5) - 0.5), Z + 0.05 * (hu(seed, 6) - 0.5), age, 0.6, seed, HI, LO);
      });
    }}));
  }
  if (O.curtains) { items.push({key: 18.6, draw: () => groundMist(g, cam, t, 18.6, 1.0, 1)}); items.push({key: 15.4, draw: () => groundMist(g, cam, t, 15.4, 0.7, 2)}); items.push({key: 1.7, draw: () => eaveSpray(g, cam, t)}); }
  items.push({key: CHIME.Z - 0.01, draw: () => chime(g, cam, t)});
  items.push({key: LANTERN.Z - LANTERN.front - 0.02, draw: () => lanternFire(g, cam, t)});
  // tall wet grass in depth slices, petals and leaves on the breeze, the out-of-focus foreground
  GRASS.forEach((L, i) => L.length && items.push({key: i + 0.5, draw: () => grass(g, cam, t, L)}));
  for (let i = 0; i < NPET; i++) { const p = petal(i, t); if (p) items.push({key: p.Z, draw: () => drawPetal(g, cam, p, t)}); }
  items.push({key: 0.9, draw: () => fgGrass(g, t)});
  items.push({key: 0.8, draw: () => fgBranch(g, t)});
  S.fg.forEach((s) => spr(s, s.Z));
  items.sort((a, b) => b.key - a.key);
  for (const it of items) it.draw();
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  lanternGlow(g, cam, t);
  if (O.post) { shojiLight(g, cam); post(g, out, t, S, cam); }
}

function house(g: C2, S: Cozy, cam: Cam, os = 1, flip = false) {
  const fl = flip ? (Z: number) => groundY(Z) : undefined;
  drawCols(g, cam, S.wall, HOUSE.wall, 6, os, fl);
  drawCols(g, cam, S.soffit, (HOUSE.eave + HOUSE.wall) / 2, 6, os, fl);
  drawCols(g, cam, S.deck, (HOUSE.deck + HOUSE.wall) / 2, 6, os, fl);
  drawCols(g, cam, S.posts, HOUSE.post, 6, os, fl);
  drawCols(g, cam, S.eave, HOUSE.eave, 6, os, fl);
}

function reflections(g: C2, S: Cozy, cam: Cam, t: number, O: CozyOpts, rings: {X: number; Z: number; age: number; seed: number; s: number}[]) {
  const os = 0.5, RB = buf('refl', W / 2, H / 2), rk = RB.getContext('2d')!;
  rk.setTransform(1, 0, 0, 1, 0, 0); rk.globalCompositeOperation = 'source-over'; rk.clearRect(0, 0, RB.width, RB.height);
  const flipAt = (s: Sprite) => { setXfFlip(rk, cam, s.Z, os, groundY(s.Z)); rk.drawImage(s.c, s.x, s.y); };
  setXfFlip(rk, cam, 1e4, os, REST.cy); rk.drawImage(S.sky, 0, 0);
  S.far.forEach(flipAt);
  const list: {Z: number; d: () => void}[] = [];
  S.sprites.forEach((s) => s.refl && list.push({Z: s.Z, d: () => flipAt(s)}));
  S.trees.forEach((tr) => list.push({Z: tr.Z, d: () => flipAt(tr.flat)}));
  list.push({Z: 26.5, d: () => house(rk, S, cam, os, true)});
  list.sort((a, b) => b.Z - a.Z).forEach((x) => x.d());
  // reflections are darker and cooler than the world
  rk.setTransform(1, 0, 0, 1, 0, 0);
  rk.globalCompositeOperation = 'multiply'; rk.fillStyle = 'rgb(150,166,170)'; rk.fillRect(0, 0, RB.width, RB.height);
  // the candle's light and the lit fire box mirrored in the wet ground (warm, stretched down by the water)
  { const p = proj(cam, LANTERN.X, LANTERN.fireY, LANTERN.Z - LANTERN.front), q = proj(cam, LANTERN.X, 0, LANTERN.Z);
    if (p && q) { const f = flick(t), ry = 2 * q.y - p.y, rg = rk.createRadialGradient(0, 0, 0, 0, 0, 1); rg.addColorStop(0, `rgba(255,180,100,${0.75 * f})`); rg.addColorStop(0.4, `rgba(220,120,50,${0.3 * f})`); rg.addColorStop(1, 'rgba(200,100,40,0)');
      rk.save(); rk.setTransform(1, 0, 0, 1, 0, 0); rk.globalCompositeOperation = 'screen'; rk.translate(p.x * 0.5, ry * 0.5); rk.scale(0.14 * p.k * 0.5, 0.45 * p.k * 0.5); rk.fillStyle = rg; rk.beginPath(); rk.arc(0, 0, 1, 0, Math.PI * 2); rk.fill(); rk.restore(); } }
  // keep them only where the ground is wet (the mask rides the ground rows)
  const MB = buf('rmask', W / 2, H / 2), mk2 = MB.getContext('2d')!;
  mk2.setTransform(1, 0, 0, 1, 0, 0); mk2.clearRect(0, 0, MB.width, MB.height);
  drawRows(mk2, cam, S.reflMask, REST.cy - 4, H, 6, os);
  rk.setTransform(1, 0, 0, 1, 0, 0); rk.globalCompositeOperation = 'destination-in'; rk.drawImage(MB, 0, 0);
  rk.globalCompositeOperation = 'source-over';
  // onto the frame in thin rows, each nudged sideways: the rain keeps the water surface trembling
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.9 * Math.min(1, O.wet * 1.1);
  const y0 = REST.cy;
  for (let y = y0; y < H; y += 4) {
    const amp = 1.6 * O.amount * (0.4 + (y - y0) / (H - y0)), dx = amp * (Math.sin(y * 0.21 + t * 9.3) * 0.6 + Math.sin(y * 0.083 - t * 6.1) * 0.4);
    g.drawImage(RB, 0, y / 2, RB.width, 2, dx, y, W, 4);
  }
  // each passing ring bends the mirror image: the crest pushes it outward, the trough just inside pulls it in
  let nw = 0;
  for (const r of rings) {
    if (nw > 40) break;
    const q = ringGeom(cam, r.X, r.Z, r.age, r.s, r.seed); if (!q || q.rad < 5 || q.y > H + 20) continue;
    const disp = 4.2 * Math.pow(1 - q.u, 1.4) * Math.min(1, q.rad / 18), bw = Math.max(2.5, q.rad * 0.22);
    for (const [r0, r1, d] of [[q.rad, q.rad + bw, disp], [Math.max(0.5, q.rad - bw), q.rad, -disp * 0.7]]) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath();
      g.ellipse(q.x, q.y, r1, r1 * q.fs, 0, 0, Math.PI * 2); g.ellipse(q.x, q.y, r0, r0 * q.fs, 0, 0, Math.PI * 2); g.clip('evenodd');
      const sc = 1 + d / Math.max(4, (r0 + r1) / 2);
      g.setTransform(sc, 0, 0, sc, q.x - q.x * sc, q.y - q.y * sc); g.drawImage(RB, 0, 0, W, H);
      g.restore();
    }
    nw++;
  }
  g.globalAlpha = 1;
}
// extra drops on the big near puddles, so the foreground water is always alive with rings
// a ring must not spread over a stone that stands in the water (the painted stone is larger than its landKind ellipse)
const onStone = (X: number, Z: number) => STONES.some((s) => ((X - s[0]) / (s[2] * 1.45)) ** 2 + ((Z - s[1]) / (s[3] * 1.6)) ** 2 < 1);
function puddleRain(t: number, amount: number, fn: (X: number, Z: number, age: number, seed: number) => void) {
  const P = [[PUDDLES[0], 14], [PUDDLES[1], 4], [PUDDLES[2], 5], [PUDDLES[7], 8], [PUDDLES[8], 8], [PUDDLES[9], 7]] as const;
  P.forEach(([p, rate0], pi) => {
    const rate = rate0 * amount; if (rate <= 0) return;
    const e1 = Math.floor(t * rate);
    for (let e = e1; e > e1 - Math.ceil(rate * RING_T) - 2; e--) {
      const te = (e + hu(e, pi, 41) * 0.9) / rate, age = t - te; if (age < 0 || age >= RING_T) continue;
      const a = hu(e, pi, 42) * Math.PI * 2, rr = Math.sqrt(hu(e, pi, 43)) * 0.85, X = p[0] + Math.cos(a) * p[2] * rr, Z = p[1] + Math.sin(a) * p[3] * rr;
      if (landKind(X, Z) !== 2) continue;
      fn(X, Z, age, (e * 97 + pi * 7919) | 0);
    }
  });
}
// a faint mist of fine spray hovering just above the wet stones and puddles
function lowMist(g: C2, cam: Cam, t: number, amount: number) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  const spots: [number, number, number][] = [...STONES.map((s) => [s[0], s[1], s[2] + 0.2] as [number, number, number]), ...PUDDLES.map((p) => [p[0], p[1], p[2] * 0.9] as [number, number, number]), ...BOULDERS.map((b) => [b[0], b[1], b[2] * 0.6] as [number, number, number])];
  spots.forEach(([X, Z, rx], i) => {
    if (Z > 16) return;
    const p = proj(cam, X + 0.08 * Math.sin(t * 0.3 + i), 0.07, Z); if (!p) return;
    const isP = i >= STONES.length && i < STONES.length + PUDDLES.length, al = (0.07 + 0.04 * Math.sin(t * 0.8 + i * 1.7)) * Math.min(1, amount) * (isP ? 2.2 : 1), w = rx * p.k * (isP ? 1.2 : 1), h = Math.max(4, (isP ? 0.2 : 0.11) * p.k);
    const mg = g.createRadialGradient(0, 0, 0, 0, 0, 1); mg.addColorStop(0, `rgba(205,216,218,${al})`); mg.addColorStop(1, 'rgba(205,216,218,0)');
    g.save(); g.translate(p.x, p.y); g.scale(w, h); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  });
  g.restore();
}
// a heavy drop knocks a flower head or a leaf down a little; it springs back (damped)
function bobs(g: C2, s: Sprite, t: number, amount: number) {
  const pts = s.bob!, r = Math.ceil(s.bobR!), n = pts.length; if (!n) return;
  const B = buf('bob', 300, 300), bk = B.getContext('2d')!, d = Math.min(2 * r, 300), sid = (s.x * 7 + s.Z * 131) | 0;
  for (let k = 0; k < 3; k++) {
    const per = 1.1 + 1.2 * hu(sid, k, 51), tt = t + per * hu(sid, k, 52), cy = Math.floor(tt / per), age = tt - cy * per;
    if (age > 0.7 || hu(sid, k, cy, 53) > 0.75 * Math.min(1, amount)) continue;
    const [px, py] = pts[(hu(sid, k, cy, 54) * n) | 0], dy = r * 0.2 * Math.exp(-age * 6.5) * Math.sin(age * 24);
    bk.setTransform(1, 0, 0, 1, 0, 0); bk.globalCompositeOperation = 'source-over'; bk.clearRect(0, 0, d, d);
    bk.drawImage(s.c, px - r, py - r, 2 * r, 2 * r, 0, 0, d, d);
    const mg = bk.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, d / 2); mg.addColorStop(0, 'rgba(0,0,0,1)'); mg.addColorStop(0.6, 'rgba(0,0,0,0.9)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    bk.globalCompositeOperation = 'destination-in'; bk.fillStyle = mg; bk.fillRect(0, 0, d, d);
    g.drawImage(B, 0, 0, d, d, s.x + px - r, s.y + py - r + dy, 2 * r, 2 * r);
    // the drop bursting on the leaf
    if (age < 0.08) { g.save(); g.globalCompositeOperation = 'screen'; g.strokeStyle = `rgba(235,242,244,${0.8 * (1 - age / 0.08)})`; g.lineWidth = Math.max(0.8, r * 0.05); g.lineCap = 'round';
      g.beginPath(); for (let j = 0; j < 4; j++) { const a = Math.PI * (1.15 + 0.7 * j / 3), l = r * (0.12 + age * 3); g.moveTo(s.x + px + Math.cos(a) * l * 0.3, s.y + py - r * 0.2 + Math.sin(a) * l * 0.3); g.lineTo(s.x + px + Math.cos(a) * l, s.y + py - r * 0.2 + Math.sin(a) * l); } g.stroke(); g.restore(); }
  }
}
// warm light of the paper doors spilling out over the boards, the umbrella and the nearest wet hydrangeas
function shojiLight(g: C2, cam: Cam) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  for (let i = 0; i < POSTS.length - 1; i++) {
    const w = bayGlow(i); if (!w) continue;
    const z = (POSTS[i] + POSTS[i + 1]) / 2, p = proj(cam, (HOUSE.deck + HOUSE.wall) / 2 - 0.1, HOUSE.deckY + 0.12, z); if (!p) continue;
    const hz = 1 - Math.exp(-z / 55), st = 0.15 * w * w * (1 - hz), R = 1.9 * p.k;
    const lg = g.createRadialGradient(0, 0, 0, 0, 0, 1); lg.addColorStop(0, `rgba(255,186,110,${st})`); lg.addColorStop(0.45, `rgba(240,150,80,${st * 0.45})`); lg.addColorStop(1, 'rgba(240,150,80,0)');
    g.save(); g.translate(p.x, p.y); g.scale(R, R * 0.4); g.fillStyle = lg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
    const q = proj(cam, 1.56, 0, z - 0.3); if (!q) continue;                     // the lit doors in the trench water
    const tg = g.createRadialGradient(0, 0, 0, 0, 0, 1); tg.addColorStop(0, `rgba(255,176,100,${st * 0.9})`); tg.addColorStop(1, 'rgba(255,176,100,0)');
    g.save(); g.translate(q.x, q.y); g.scale(0.5 * q.k, 0.09 * q.k); g.fillStyle = tg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.restore();
}
// cool blue-grey rain mist between the fence and the trees behind it: pushes the trees back, ties the shot together
function bgMist(g: C2, cam: Cam, t: number) {
  const Z = 20.2, p = proj(cam, 0, 0, Z)!, top = proj(cam, 0, 10, Z)!.y, xmax = proj(cam, HOUSE.eave, 0, Z)!.x;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(0, 0, xmax, p.y + 4); g.clip();
  const vg = g.createLinearGradient(0, top, 0, p.y); vg.addColorStop(0, 'rgba(150,168,190,0)'); vg.addColorStop(0.55, 'rgba(150,168,190,0.14)'); vg.addColorStop(1, 'rgba(150,168,190,0.26)');
  g.fillStyle = vg; g.fillRect(0, top, xmax, p.y - top + 4);
  for (let i = 0; i < 5; i++) {
    const x = ((i * 0.23 + t * 0.008) % 1.3 - 0.15) * W, y = p.y - p.k * (1.2 + 1.8 * hu(i, 61)), al = 0.1 + 0.06 * Math.sin(t * 0.4 + i * 2);
    const mg = g.createRadialGradient(0, 0, 0, 0, 0, 1); mg.addColorStop(0, `rgba(156,174,194,${al})`); mg.addColorStop(1, 'rgba(156,174,194,0)');
    g.save(); g.translate(x, y); g.scale(W * 0.28, p.k * 2.2); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.restore();
}
// slow, faint, cool blue-grey mist lying low along the back fence and the tree bases
function groundMist(g: C2, cam: Cam, t: number, Z: number, s: number, seed: number) {
  const p = proj(cam, 0, 0, Z), xmax = proj(cam, HOUSE.eave, 0, Z); if (!p || !xmax) return;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(0, 0, xmax.x, H); g.clip();
  const vg = g.createLinearGradient(0, p.y - 1.1 * p.k, 0, p.y + 0.2 * p.k); vg.addColorStop(0, 'rgba(146,164,186,0)'); vg.addColorStop(0.7, `rgba(146,164,186,${0.16 * s})`); vg.addColorStop(1, `rgba(146,164,186,${0.22 * s})`);
  g.fillStyle = vg; g.fillRect(0, p.y - 1.1 * p.k, xmax.x, 1.3 * p.k);
  for (let i = 0; i < 7; i++) {
    const x = ((i / 7 + hu(i, seed, 71) * 0.1 + t * 0.006 * (1 + hu(i, seed, 72))) % 1.2 - 0.1) * W, y = p.y - p.k * (0.15 + 0.5 * hu(i, seed, 73)), al = (0.09 + 0.05 * Math.sin(t * 0.35 + i * 1.9)) * s;
    const mg = g.createRadialGradient(0, 0, 0, 0, 0, 1); mg.addColorStop(0, `rgba(158,176,196,${al})`); mg.addColorStop(1, 'rgba(158,176,196,0)');
    g.save(); g.translate(x, y); g.scale(W * 0.16, p.k * 0.55); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.restore();
}
// rain bouncing off the roof tiles: a fine pale spray hanging just above the eave line
function eaveSpray(g: C2, cam: Cam, t: number) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  for (let i = 0; i < 16; i++) {
    const z = 2.0 + i * 0.85 + 0.3 * Math.sin(t * 0.5 + i), p = proj(cam, HOUSE.eave + 0.15, HOUSE.eaveY + 0.32, z); if (!p) continue;
    const al = (0.11 + 0.05 * Math.sin(t * 1.3 + i * 2.3)) * Math.exp(-z / 30), mg = g.createRadialGradient(0, 0, 0, 0, 0, 1); mg.addColorStop(0, `rgba(208,218,224,${al})`); mg.addColorStop(1, 'rgba(208,218,224,0)');
    g.save(); g.translate(p.x, p.y); g.scale(0.9 * p.k, 0.22 * p.k); g.fillStyle = mg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.restore();
}
function setXfFlip(k: C2, cam: Cam, Z: number, os: number, about: number) { setXf(k, cam, Z, os, about); }

// the glass wind chime under the eave: a pendulum on its string, the paper strip swinging wider and later
function chime(g: C2, cam: Cam, t: number) {
  const top = proj(cam, CHIME.X, HOUSE.eaveY, CHIME.Z); if (!top) return;
  const k = top.k, a = air(t);
  const th = 0.03 * Math.sin(t * 1.05) + 0.07 * (a - AIR0) + sway(t, 2.1, 0.16, 0.26);
  const th2 = th + 0.025 * Math.sin(t * 1.6 - 0.8) + sway(t - 0.15, 3.0, 0.14, 0.28);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.lineCap = 'round';
  g.strokeStyle = '#2a211b'; g.lineWidth = Math.max(1, k * 0.008);
  g.beginPath(); g.arc(top.x, top.y + k * 0.012, k * 0.01, 0, Math.PI * 2); g.stroke();                      // hook
  g.save(); g.translate(top.x, top.y + k * 0.02); g.rotate(-th);
  const L = CHIME.hang * k, br = 0.095 * k;
  g.strokeStyle = 'rgba(40,30,26,0.9)'; g.lineWidth = Math.max(0.8, k * 0.003); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, L); g.stroke();
  // the bell: a clear glass dome, a painted indigo wave, the sky on its shoulder
  g.translate(0, L);
  const dome = () => { g.beginPath(); g.moveTo(-br, br * 1.05); g.bezierCurveTo(-br * 1.02, br * 0.1, -br * 0.62, -br * 0.15, 0, -br * 0.15); g.bezierCurveTo(br * 0.62, -br * 0.15, br * 1.02, br * 0.1, br, br * 1.05); g.closePath(); };
  g.fillStyle = 'rgba(52,64,72,0.82)'; dome(); g.fill();
  g.save(); dome(); g.clip();
  g.strokeStyle = 'rgba(30,40,66,0.5)'; g.lineWidth = br * 0.16; g.beginPath();
  for (let x = -br; x <= br; x += br * 0.1) g.lineTo(x, br * 0.62 + Math.sin(x / br * 7) * br * 0.08); g.stroke();
  g.fillStyle = 'rgba(98,36,30,0.85)'; g.beginPath(); g.ellipse(br * 0.3, br * 0.3, br * 0.16, br * 0.09, -0.3, 0, Math.PI * 2); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(184,202,212,0.45)'; g.lineWidth = Math.max(0.7, br * 0.04); g.beginPath(); g.moveTo(-br * 0.7, br * 0.5); g.quadraticCurveTo(-br * 0.74, br * 0.04, -br * 0.3, -br * 0.08); g.stroke();
  g.strokeStyle = 'rgba(16,20,24,0.75)'; g.lineWidth = Math.max(0.6, br * 0.04); dome(); g.stroke();
  g.strokeStyle = 'rgba(232,160,84,0.5)'; g.lineWidth = Math.max(0.7, br * 0.05); g.beginPath(); g.moveTo(br * 0.35, -br * 0.12); g.bezierCurveTo(br * 0.8, -br * 0.08, br * 1.0, br * 0.3, br * 0.98, br * 1.0); g.stroke();
  // a bead on the rim, swelling and letting go every ~1.7 s
  const u = (t % 1.7) / 1.7, bb = br * (0.06 + 0.1 * u);
  g.fillStyle = `rgba(180,194,202,${0.2 + 0.25 * u})`; g.beginPath(); g.arc(br * 0.85, br * 1.08 + bb, bb, 0, Math.PI * 2); g.fill();
  // clapper string and the paper strip below, swinging on its own
  g.rotate(-(th2 - th));
  g.strokeStyle = 'rgba(40,30,26,0.8)'; g.lineWidth = Math.max(0.7, k * 0.0025); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, br * 2.2); g.stroke();
  g.fillStyle = '#8d6a4a'; g.fillRect(-br * 0.06, br * 0.7, br * 0.12, br * 0.3);
  const sw = br * 0.5, sh = br * 3.0, sy = br * 2.2, bend = 0.04 * Math.sin(t * 1.9) + 0.06 * (air(t - 0.5) - AIR0) + sway(t - 0.3, 3.4, 0.16, 0.16);
  g.fillStyle = '#6f6a5c'; g.beginPath(); g.moveTo(-sw / 2, sy); g.lineTo(sw / 2, sy); g.quadraticCurveTo(sw / 2 + sh * bend * 0.5, sy + sh * 0.5, sw / 2 + sh * bend, sy + sh); g.lineTo(-sw / 2 + sh * bend, sy + sh); g.quadraticCurveTo(-sw / 2 + sh * bend * 0.5, sy + sh * 0.5, -sw / 2, sy); g.fill();
  g.strokeStyle = 'rgba(226,156,86,0.5)'; g.lineWidth = Math.max(0.6, sw * 0.08); g.beginPath(); g.moveTo(sw / 2, sy); g.quadraticCurveTo(sw / 2 + sh * bend * 0.5, sy + sh * 0.5, sw / 2 + sh * bend, sy + sh); g.stroke();
  g.strokeStyle = 'rgba(30,24,20,0.55)'; g.lineWidth = Math.max(0.6, sw * 0.08);
  for (let i = 0; i < 4; i++) { const yy = sy + sh * (0.2 + i * 0.17); g.beginPath(); g.moveTo(-sw * 0.15 + sh * bend * (yy - sy) / sh, yy); g.lineTo(sw * 0.12 + sh * bend * (yy - sy) / sh, yy + sh * 0.06); g.stroke(); }
  g.restore();
}
// a damped pendulum (natural frequency w rad/s, damping ratio z) driven by changes in the air
function sway(t: number, w: number, z: number, gain: number) {
  let th = 0; const dt = 0.05;
  for (let i = 1; i <= 170; i++) { const tau = i * dt, da = air(t - tau) - air(t - tau - dt); th += gain * da * Math.exp(-z * w * tau) * Math.sin(w * tau) * w * 0.5; }
  return th;
}
// rain curtains: wide, soft sheets of heavier rain drifting across the garden with the air, and a low mist band
let CURT: HTMLCanvasElement | null = null;
function curtains(g: C2, cam: Cam, t: number, amount: number) {
  if (!CURT) {
    CURT = mk(1024, 1024); const k = CURT.getContext('2d')!, r = rng(515), sl = AIR0 / RAIN.v;
    for (let i = 0; i < 2600; i++) { const x = r() * 1024, y = r() * 1024, l = 30 + r() * 90; k.strokeStyle = `rgba(225,232,234,${0.05 + r() * 0.08})`; k.lineWidth = 1 + r() * 1.5;
      for (const [ox, oy] of [[0, 0], [0, -1024], [-1024, 0], [1024, 0], [-1024, -1024], [1024, -1024]]) { k.beginPath(); k.moveTo(x + ox - l * sl, y + oy); k.lineTo(x + ox, y + oy + l); k.stroke(); } }
  }
  const p = proj(cam, 0, 0, 22)!, sc = p.k / 57;                       // the sheets sit ~22 m away
  const xmax = proj(cam, HOUSE.eave, 0, 22)!.x;                        // the house is nearer than the sheets: stop at its eave
  const CB = buf('curt', W / 2, H / 2), ck = CB.getContext('2d')!;
  ck.setTransform(0.5, 0, 0, 0.5, 0, 0); ck.globalCompositeOperation = 'source-over'; ck.clearRect(0, 0, W, H);
  ck.save(); ck.beginPath(); ck.rect(0, 0, xmax, p.y); ck.clip();
  const fall = t * 520 * (RAIN.v / 6.4) * sc, yoff = fall % 1024, xoff = (fall * AIR0 / RAIN.v) % 1024;
  ck.globalAlpha = Math.min(1, amount);
  for (let y = -1024 + yoff; y < p.y; y += 1024) for (let x = -1024 + xoff; x < xmax; x += 1024) ck.drawImage(CURT, x, y);
  ck.restore();
  // waves of heavier and lighter rain drifting across with the breeze: a soft horizontal mask, no hard edges
  const lg = ck.createLinearGradient(0, 0, W, 0);
  for (let i = 0; i <= 32; i++) {
    const x = i / 32, w1 = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (x * 2.1 - t * 0.05) + 1.2 * Math.sin(Math.PI * 2 * (x * 0.7 + t * 0.021)));
    lg.addColorStop(x, `rgba(0,0,0,${(0.12 + 0.8 * w1 * w1).toFixed(3)})`);
  }
  ck.globalCompositeOperation = 'destination-in'; ck.fillStyle = lg; ck.fillRect(0, 0, W, H);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.75; g.drawImage(CB, 0, 0, W, H); g.globalAlpha = 1;
  // a low band of mist hanging over the garden, drifting slowly
  const mg = g.createLinearGradient(0, p.y - 90, 0, p.y + 50); mg.addColorStop(0, 'rgba(200,212,210,0)'); mg.addColorStop(0.6, 'rgba(200,212,210,0.2)'); mg.addColorStop(1, 'rgba(200,212,210,0)');
  g.globalCompositeOperation = 'source-over'; g.fillStyle = mg;
  for (let i = 0; i < 4; i++) {
    const x = ((i * 0.31 + t * 0.006) % 1.2 - 0.1) * W;
    g.save(); g.translate(x, p.y - 20); g.scale(1, 0.25); g.beginPath(); g.arc(0, 0, 520, 0, Math.PI * 2); g.restore(); g.save(); g.globalAlpha = 0.9; g.fill(); g.restore();
  }
  g.restore();
}

let GRAIN: HTMLCanvasElement | null = null;
function post(g: C2, out: HTMLCanvasElement, t: number, S: Cozy, cam: Cam) {
  // bloom only from the light sources: the paper doors (the wall plane, thresholded) and the candle flame
  const A = buf('bloomSrc', 480, 270), ak = A.getContext('2d')!, B = buf('bloom', 480, 270), bk = B.getContext('2d')!;
  ak.setTransform(1, 0, 0, 1, 0, 0); ak.globalCompositeOperation = 'source-over'; ak.clearRect(0, 0, 480, 270);
  drawCols(ak, cam, S.wall, HOUSE.wall, 6, 0.25);
  ak.globalCompositeOperation = 'destination-out'; drawCols(ak, cam, S.posts, HOUSE.post, 6, 0.25); ak.globalCompositeOperation = 'source-over';   // the posts block the glow
  ak.setTransform(1, 0, 0, 1, 0, 0);
  const fp = proj(cam, LANTERN.X, LANTERN.fireY, LANTERN.Z - LANTERN.front);
  if (fp) { const f = flick(t), fg2 = ak.createRadialGradient(fp.x / 4, fp.y / 4, 0, fp.x / 4, fp.y / 4, fp.k * 0.08); fg2.addColorStop(0, `rgba(255,220,160,${f})`); fg2.addColorStop(1, 'rgba(255,200,140,0)'); ak.fillStyle = fg2; ak.fillRect(0, 0, 480, 270); }
  bk.setTransform(1, 0, 0, 1, 0, 0); bk.globalCompositeOperation = 'source-over'; bk.clearRect(0, 0, 480, 270); bk.filter = 'brightness(0.92) contrast(2.8) blur(4px)'; bk.drawImage(A, 0, 0); bk.filter = 'none';
  bk.globalCompositeOperation = 'source-atop'; bk.fillStyle = 'rgba(255,170,96,0.35)'; bk.fillRect(0, 0, 480, 270); bk.globalCompositeOperation = 'source-over';
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3; g.drawImage(B, 0, 0, W, H); g.restore();
  // grade: rainy-season cool in the shadows, a touch of green, the warm doors kept warm by the bloom
  g.save();
  g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(70,110,120,0.22)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(24,40,52,0.06)'; g.fillRect(0, 0, W, H);
  // value depth: the near ground and the eave corner sit darker than the misty distance
  g.globalCompositeOperation = 'multiply';
  const fgd = g.createLinearGradient(0, H * 0.62, 0, H); fgd.addColorStop(0, 'rgba(255,255,255,1)'); fgd.addColorStop(1, 'rgb(150,160,160)');
  g.fillStyle = fgd; g.fillRect(0, H * 0.62, W, H * 0.38);
  g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(30,60,60,0.18)'; g.fillRect(0, 0, W, H);
  g.restore();
  const v = g.createRadialGradient(W / 2, H * 0.48, H * 0.42, W / 2, H * 0.5, H * 1.05);
  v.addColorStop(0, 'rgba(10,20,22,0)'); v.addColorStop(1, 'rgba(8,16,18,0.38)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  if (!GRAIN) {
    GRAIN = mk(W + 64, H + 64); const gk = GRAIN.getContext('2d')!, id = gk.createImageData(GRAIN.width, GRAIN.height), q = rng(2468);
    for (let i = 0; i < id.data.length; i += 4) { const val = 128 + (q() + q() + q() - 1.5) * 90; id.data[i] = id.data[i + 1] = id.data[i + 2] = val; id.data[i + 3] = 255; }
    gk.putImageData(id, 0, 0);
  }
  const fr = Math.floor(t * 12), ox = -((fr * 37) % 64), oy = -((fr * 23) % 64);
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.035; g.drawImage(GRAIN, ox, oy); g.restore();
}


// ---------- the hero lantern's candle ----------
export const flick = (t: number) => 0.86 + 0.06 * Math.sin(t * 11.3) + 0.04 * Math.sin(t * 23.1 + 1.3) + 0.05 * (hu(Math.floor(t * 9), 81) - 0.5);
function lanternFire(g: C2, cam: Cam, t: number) {
  const p = proj(cam, LANTERN.X, LANTERN.fireY, LANTERN.Z - LANTERN.front); if (!p) return;
  const k = p.k, f = flick(t), ww = 0.06 * k, wh = 0.075 * k;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
  g.beginPath(); g.rect(p.x - ww, p.y - wh, ww * 2, wh * 2); g.clip();
  // the inside of the fire box, lit by the candle
  const ig = g.createRadialGradient(p.x, p.y + wh * 0.3, 0, p.x, p.y, wh * 1.6); ig.addColorStop(0, `rgba(255,186,104,${0.9 * f})`); ig.addColorStop(0.55, `rgba(176,90,36,${0.7 * f})`); ig.addColorStop(1, 'rgba(70,32,12,0.9)');
  g.fillStyle = ig; g.fillRect(p.x - ww, p.y - wh, ww * 2, wh * 2);
  g.fillStyle = 'rgba(214,196,164,0.95)'; g.fillRect(p.x - 0.008 * k, p.y + 0.012 * k, 0.016 * k, 0.07 * k);          // the candle
  const sway = 0.004 * k * Math.sin(t * 7.3) + 0.002 * k * Math.sin(t * 17.1) + 0.003 * k * (air(t) - AIR0), fy = p.y + 0.012 * k;
  const drop = (w: number, h: number) => { g.beginPath(); g.moveTo(p.x - w, fy); g.bezierCurveTo(p.x - w * 1.1, fy - h * 0.35, p.x - w * 0.5 + sway * 0.5, fy - h * 0.75, p.x + sway, fy - h); g.bezierCurveTo(p.x + w * 0.5 + sway * 0.5, fy - h * 0.75, p.x + w * 1.1, fy - h * 0.35, p.x + w, fy); g.quadraticCurveTo(p.x, fy + w * 0.6, p.x - w, fy); g.fill(); };
  const fh = 0.05 * k * (0.88 + 0.18 * f), fw = 0.011 * k;
  g.fillStyle = 'rgba(255,150,60,0.85)'; drop(fw * 1.4, fh * 1.12);
  g.fillStyle = 'rgba(255,238,196,0.95)'; drop(fw * 0.7, fh * 0.72);
  g.restore();
  // warm light on the stone around the opening and under the roof
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  const og = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.32 * k); og.addColorStop(0, `rgba(255,170,90,${0.3 * f})`); og.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = og; g.fillRect(p.x - 0.32 * k, p.y - 0.32 * k, 0.64 * k, 0.64 * k);
  const hg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.95 * k); hg.addColorStop(0, `rgba(255,168,92,${0.08 * f})`); hg.addColorStop(1, 'rgba(255,168,92,0)');
  g.fillStyle = hg; g.fillRect(p.x - 0.95 * k, p.y - 0.95 * k, 1.9 * k, 1.9 * k);
  g.restore();
}
// the pool of candle light on the wet mud, the grass roots and the nearby puddles
function lanternPool(g: C2, cam: Cam, t: number) {
  const p = proj(cam, LANTERN.X + 0.25, 0, LANTERN.Z - 0.5); if (!p) return;
  const f = flick(t), fs = Math.min(0.6, cam.h / (LANTERN.Z - 0.5 - cam.dz)), R = 2.0 * p.k;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  const lg = g.createRadialGradient(0, 0, 0, 0, 0, 1); lg.addColorStop(0, `rgba(255,160,80,${0.5 * f})`); lg.addColorStop(0.45, `rgba(220,120,50,${0.2 * f})`); lg.addColorStop(1, 'rgba(200,100,40,0)');
  g.translate(p.x, p.y); g.scale(R, R * fs); g.fillStyle = lg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  g.restore();
}
// after everything near it is drawn: a faint warm wash on the grass and stones around the lantern
function lanternGlow(g: C2, cam: Cam, t: number) {
  const p = proj(cam, LANTERN.X, 0.7, LANTERN.Z - 0.3); if (!p) return;
  const f = flick(t), R = 1.5 * p.k;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  const lg = g.createRadialGradient(0, 0, 0, 0, 0, 1); lg.addColorStop(0, `rgba(255,160,80,${0.08 * f})`); lg.addColorStop(1, 'rgba(255,160,80,0)');
  g.translate(p.x, p.y); g.scale(R, R * 0.8); g.fillStyle = lg; g.beginPath(); g.arc(0, 0, 1, 0, Math.PI * 2); g.fill();
  g.restore();
}

// ---------- tall wet grass: clumps along the stones, puddles, rocks and the lantern, bent by the same breeze ----------
type Clump = {X: number; Z: number; n: number; h: number; seed: number; bl: number[]; fl: boolean};
const GRASS: Clump[][] = [];
{
  const r = rng(4242), out: Clump[] = [];
  // earth only: the clump's foot, a margin around it, and nothing that the blades could rise over just behind it (a stone or a puddle)
  const earth = (X: number, Z: number) => landKind(X, Z) === 1 && !STONES.some((s) => ((X - s[0]) / (s[2] * 1.25)) ** 2 + ((Z - s[1]) / (s[3] * 1.3)) ** 2 < 1);
  const ok = (X: number, Z: number) => Z > 2.3 && Z < 17 && X < 1.25 && earth(X, Z) && earth(X - 0.18, Z) && earth(X + 0.18, Z) && earth(X, Z - 0.12) && earth(X, Z + 0.25) && earth(X, Z + 0.5) && earth(X, Z + 0.8) && earth(X - 0.3, Z + 0.4) && earth(X + 0.3, Z + 0.4) && earth(X - 0.3, Z) && earth(X + 0.3, Z) && Math.hypot((X - LANTERN.X) / 0.6, (Z - LANTERN.Z) / 0.45) > 1;
  const add = (X: number, Z: number, hm = 1) => { if (!ok(X, Z)) return; const n = 12 + ((r() * 14) | 0), seed = (r() * 1e6) | 0, bl: number[] = [];
    for (let i = 0; i < n; i++) { const bx = X + (hu(seed, i, 1) - 0.5) * 0.22; if (earth(bx - 0.08, Z) && earth(bx + 0.08, Z) && earth(bx, Z + 0.3) && earth(bx, Z + 0.6)) bl.push(i); }
    out.push({X, Z, n, h: (0.16 + r() * 0.34) * hm, seed, bl, fl: seed % 4 === 0}); };
  // around a stone only on its far side and flanks: the stones are part of the ground, so grass behind one must not overlap it
  for (const s of STONES) for (let j = 0; j < 4; j++) { const a = Math.PI * (0.02 + 0.96 * r()); add(s[0] + Math.cos(a) * s[2] * 1.5, s[1] + Math.sin(a) * s[3] * 1.7, 0.8); }
  for (const p of PUDDLES) for (let j = 0; j < 12; j++) { const a = Math.PI * (-0.08 + 1.16 * r()); add(p[0] + Math.cos(a) * p[2] * 1.3, p[1] + Math.sin(a) * p[3] * 1.45); }
  // where the hydrangeas stood: tall wet grass along the veranda and in the garden corner
  for (let j = 0; j < 9; j++) add(1.0 + r() * 0.2, (j < 5 ? 4.9 : 9.5) + r() * 1.3, 1.35);
  for (let j = 0; j < 10; j++) add(-5.0 + (r() - 0.5) * 1.6, 13.2 + (r() - 0.5) * 0.9, 1.4);
  for (const b of BOULDERS) for (let j = 0; j < 4; j++) add(b[0] + (r() - 0.5) * b[2] * 1.2, b[1] - b[2] * 0.22 + r() * 0.08, 1.1);
  for (let j = 0; j < 7; j++) { const a = Math.PI * (0.1 + 0.8 * r()) + (r() < 0.5 ? 0 : Math.PI); add(LANTERN.X + Math.cos(a) * 0.55, LANTERN.Z + Math.sin(a) * 0.42, 1.2); }
  for (let i = 0; i < 45; i++) { const Z = 2.4 + Math.pow(r(), 1.4) * 13, X = -0.9 - r() * (1.6 + Z * 0.6); add(X, Z, 0.9 + r() * 0.5); }
  for (const c of out) { const i = Math.floor(c.Z); (GRASS[i] ??= []).push(c); }
  for (let i = 0; i < GRASS.length; i++) GRASS[i] ??= [];
}
const GCOL = ['#16261a', '#213723', '#2f4a2c'];
const breeze = (x: number, t: number, ph: number) => 0.2 + 0.09 * Math.sin(t * 1.3 - x * 0.004 + ph) + 0.5 * gustEnv(t - x / W * 0.8);
function grass(g: C2, cam: Cam, t: number, L: Clump[]) {
  const P = [new Path2D(), new Path2D(), new Path2D()], HL = new Path2D(), FW = new Path2D(), FB = new Path2D();
  let z = 0, n = 0;
  for (const c of L) {
    const p = proj(cam, c.X, 0, c.Z); if (!p || p.x < -80 || p.x > W + 80) continue;
    const k = p.k, lean = breeze(p.x, t, c.seed % 7); z += c.Z; n++;
    for (const i of c.bl) {
      const u = hu(c.seed, i, 1), v = hu(c.seed, i, 2), w = hu(c.seed, i, 3);
      const bx = p.x + (u - 0.5) * 0.22 * k, by = p.y + (v - 0.5) * 0.02 * k, hh = c.h * k * (0.5 + 0.5 * w), splay = (u - 0.5) * 1.2;
      const bend = splay * 0.55 + lean * (0.55 + 0.7 * w) + 0.05 * Math.sin(t * (4.5 + 3 * v) + i * 1.7);
      const droop = Math.max(0, Math.abs(bend) - 0.45);                          // heavy wet tips bow over
      const tx = bx + bend * hh * 0.72, ty = by - hh * (1 - 0.32 * Math.abs(bend)) + hh * 0.35 * droop, mx = bx + bend * hh * 0.2, my = by - hh * 0.62;
      const bw = Math.max(0.55, 0.006 * k * (0.7 + 0.6 * v));
      const Q = P[Math.min(2, (w * 3) | 0)];
      Q.moveTo(bx - bw, by); Q.quadraticCurveTo(mx - bw * 0.5, my, tx, ty); Q.quadraticCurveTo(mx + bw * 0.5, my, bx + bw, by); Q.closePath();
      if (w > 0.55) { HL.moveTo(mx, my); HL.quadraticCurveTo((mx + tx) / 2, (my + ty) / 2 - hh * 0.04, tx, ty); }
      if (c.fl && hu(c.seed, i, 9) < 0.2) { const F = hu(c.seed, i, 10) < 0.55 ? FW : FB, fr = Math.max(0.9, 0.009 * k); F.moveTo(tx + fr, ty); F.arc(tx, ty, fr, 0, Math.PI * 2); }
    }
  }
  if (!n) return;
  const hz = 1 - Math.exp(-(z / n) / 55);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over';
  P.forEach((Q, i) => { g.fillStyle = mixHex(GCOL[i], '#bcc8c4', hz * 0.9); g.fill(Q); });
  g.strokeStyle = `rgba(196,212,210,${0.22 * (1 - hz)})`; g.lineWidth = 0.7; g.stroke(HL);
  g.fillStyle = `rgba(212,218,222,${0.75 * (1 - hz)})`; g.fill(FW); g.fillStyle = `rgba(156,174,212,${0.75 * (1 - hz)})`; g.fill(FB);
  g.restore();
}
function mixHex(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

// ---------- wet petals and leaves carried diagonally across the frame by the breeze ----------
const NPET = 16;
type Pet = {X: number; Y: number; Z: number; a: number; fl: number; s: number; kind: number; al: number};
function petal(i: number, t: number): Pet | null {
  const per = 7 + 5 * hu(i, 71), tt = t + per * hu(i, 72), cyc = Math.floor(tt / per), age = tt - cyc * per;
  const Z = 1.8 + 8 * hu(i, cyc, 73), Y0 = 1.2 + 2.2 * hu(i, cyc, 74), wide = 1.6 * Z * REST.cx / REST.f;    // frame width in metres at Z
  const x0 = -(REST.cx + 60) * Z / REST.f, vx = (wide + 1) / per * (0.95 + 0.2 * hu(i, cyc, 75)), vy = 0.12 + 0.2 * hu(i, cyc, 76);
  const X = x0 + vx * age + 0.18 * Math.sin(age * 0.9 + i), Y = Y0 - vy * age + 0.12 * Math.sin(age * 2.1 + i * 1.3);
  if (Y < 0.02 || roofCull(X, Y, Z) || X > HOUSE.deck - 0.1) return null;
  const al = Math.min(1, age / 0.6, (per - age) / 0.8);
  return {X, Y, Z, a: age * (1.5 + 2.5 * hu(i, 77)) + i, fl: Math.cos(age * (2 + 3 * hu(i, 78)) + i), s: 0.025 + 0.025 * hu(i, cyc, 79), kind: 1, al};
}
function drawPetal(g: C2, cam: Cam, p: Pet, t: number) {
  const q = proj(cam, p.X, p.Y, p.Z); if (!q || p.al <= 0) return;
  const sz = p.s * q.k, hz = 1 - Math.exp(-p.Z / 55);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = p.al * (1 - hz * 0.6);
  g.translate(q.x, q.y); g.rotate(p.a + 0.2 * Math.sin(t)); g.scale(1, Math.max(0.15, Math.abs(p.fl)));
  if (p.kind === 0) {                       // a hydrangea floret: four dull wet petals
    g.fillStyle = p.fl > 0 ? '#6a6f9c' : '#7d6a92';
    for (let j = 0; j < 4; j++) { g.rotate(Math.PI / 2); g.beginPath(); g.ellipse(sz * 0.45, 0, sz * 0.45, sz * 0.32, 0, 0, Math.PI * 2); g.fill(); }
  } else {                                  // a soaked leaf
    g.fillStyle = p.fl > 0 ? '#5a5a2c' : '#4a3a22'; g.beginPath(); g.ellipse(0, 0, sz * 1.2, sz * 0.5, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(20,16,10,0.5)'; g.lineWidth = Math.max(0.5, sz * 0.08); g.beginPath(); g.moveTo(-sz * 1.2, 0); g.lineTo(sz * 1.2, 0); g.stroke();
  }
  g.restore();
}

// ---------- the foreground at the lens: blurred wet grass along the bottom, a dark branch over the top-left ----------
function fgGrass(g: C2, t: number) {
  const B = buf('fgg', W / 2, H / 2), bk = B.getContext('2d')!;
  bk.setTransform(0.5, 0, 0, 0.5, 0, 0); bk.globalCompositeOperation = 'source-over'; bk.clearRect(0, 0, W, H);
  const P = [new Path2D(), new Path2D()], RIM = new Path2D();
  for (let i = 0; i < 90; i++) {
    const u = hu(i, 91), side = u < 0.55 ? u / 0.55 * 0.36 : u < 0.85 ? 0.62 + (u - 0.55) / 0.3 * 0.38 : 0.36 + (u - 0.85) / 0.15 * 0.26;
    const bx = side * W, by = H + 30, hh = (120 + 300 * hu(i, 92)) * (side > 0.36 && side < 0.62 ? 0.45 : 1), w = 3 + 5 * hu(i, 93);
    const lean = 0.16 + 0.08 * Math.sin(t * 1.1 + bx * 0.003) + 0.38 * gustEnv(t - bx / W * 0.8 - 0.2), bend = (hu(i, 94) - 0.5) * 0.8 + lean;
    const tx = bx + bend * hh * 0.7, ty = by - hh * (1 - 0.3 * Math.abs(bend)), mx = bx + bend * hh * 0.18, my = by - hh * 0.6;
    const Q = P[hu(i, 95) < 0.5 ? 0 : 1];
    Q.moveTo(bx - w, by); Q.quadraticCurveTo(mx - w * 0.5, my, tx, ty); Q.quadraticCurveTo(mx + w * 0.5, my, bx + w, by); Q.closePath();
    RIM.moveTo(mx - w * 0.3, my); RIM.quadraticCurveTo((mx + tx) / 2 - w * 0.2, (my + ty) / 2, tx, ty);
  }
  bk.fillStyle = 'rgba(14,22,16,0.96)'; bk.fill(P[0]); bk.fillStyle = 'rgba(22,34,24,0.96)'; bk.fill(P[1]);
  bk.strokeStyle = 'rgba(150,170,172,0.35)'; bk.lineWidth = 2.5; bk.stroke(RIM);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.filter = 'blur(7px)'; g.drawImage(B, 0, 0, W, H); g.filter = 'none'; g.restore();
}
let BRANCH: HTMLCanvasElement | null = null;
function fgBranch(g: C2, t: number) {
  if (!BRANCH) {
    const S = mk(1000, 640), k = S.getContext('2d')!, r = rng(3131);
    // a wet branch reaching in from beyond the top-left corner, a few twigs, dark leaves with a cool sky rim
    const pts: [number, number][] = [[-60, -40], [180, 60], [420, 120], [640, 150], [820, 190]];
    k.strokeStyle = '#0c120d'; k.lineCap = 'round';
    for (let i = 0; i < pts.length - 1; i++) { k.lineWidth = 34 - i * 7; k.beginPath(); k.moveTo(pts[i][0], pts[i][1]); k.lineTo(pts[i + 1][0], pts[i + 1][1]); k.stroke(); }
    const twigs: [number, number, number][] = [];
    for (let i = 0; i < 9; i++) { const s = 0.15 + r() * 0.8, j = Math.min(3, Math.floor(s * 4)), u = s * 4 - j, x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u, a = 0.4 + r() * 1.2, L = 60 + r() * 110;
      k.lineWidth = 7; k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); k.stroke(); twigs.push([x + Math.cos(a) * L, y + Math.sin(a) * L, a]); }
    for (const [x, y, a] of [...twigs, ...pts.slice(2).map((p) => [p[0], p[1], 0.6] as [number, number, number])]) for (let j = 0; j < 7; j++) {
      const la = a + (r() - 0.5) * 2.2, L = 46 + r() * 40, lx = x + (r() - 0.5) * 40, ly = y + (r() - 0.5) * 30;
      k.save(); k.translate(lx, ly); k.rotate(la); k.fillStyle = r() < 0.5 ? '#0f1a12' : '#15241a';
      k.beginPath(); k.moveTo(0, 0); k.bezierCurveTo(L * 0.4, -L * 0.28, L * 0.85, -L * 0.12, L, 0); k.bezierCurveTo(L * 0.85, L * 0.14, L * 0.4, L * 0.3, 0, 0); k.fill();
      k.strokeStyle = 'rgba(150,170,176,0.28)'; k.lineWidth = 2; k.beginPath(); k.moveTo(L * 0.15, -L * 0.15); k.quadraticCurveTo(L * 0.5, -L * 0.26, L * 0.9, -L * 0.06); k.stroke();
      k.restore();
    }
    BRANCH = mk(1000, 640); const bk = BRANCH.getContext('2d')!; bk.filter = 'blur(11px)'; bk.drawImage(S, 0, 0); bk.filter = 'none';
  }
  const ang = 0.012 * Math.sin(t * 0.8) + 0.025 * gustEnv(t - 0.05);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.translate(-60, -40); g.rotate(ang); g.globalAlpha = 0.97; g.drawImage(BRANCH, 0, 0); g.restore();
}
