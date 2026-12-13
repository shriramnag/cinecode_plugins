// The rain engine. Rain is a 3D VOLUME of falling drops seen through the scene camera (cam.ts), drawn in depth
// bands so it slots between the scene's layers (a drop behind a tree is hidden by it, a drop in front is not).
//   - each drop falls from above the frame to the ground at a steady (terminal) speed, pushed sideways by the air;
//   - the camera shutter turns it into a streak: length = speed x shutter, so near drops make long, thick streaks;
//   - when it lands it makes a splash crown on the ground or a ring ripple on a puddle, at the real landing spot;
//   - the scene says where rain can't fall (under a roof, inside a wall) and what each landing spot is.
// Every frame is a pure function of t: drops are hashed from (band, index, cycle), no state, no Math.random().
import {Cam, W, H, M, proj, LENS} from './cam';

type C2 = CanvasRenderingContext2D;
export type RGB = [number, number, number];

// integer hash -> [0, 1)
export function hu(a: number, b: number, c = 0, d = 0) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x9e37, 0x165667b1) ^ Math.imul((c | 0) + 0x3c6e, 0x9e3779b1) ^ Math.imul((d | 0) + 0x7f4a, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// a depth band of rain: drops between z0 and z1 metres, n of them on screen at full amount
export type Band = {z0: number; z1: number; n: number; a: number; w: number; soft?: boolean; splash?: boolean; vm?: number; sm?: number};
export type Rain = {
  seed: number;
  bands: Band[];
  amount: number;                 // knob: 0 = dry, 0.3 drizzle, 1 steady rain, 2 downpour (scales the drop count)
  v: number;                      // knob: fall speed, m/s (real rain 4-9; anime reads best ~6)
  shutter: number;                // knob: streak length in seconds of fall (1/30 = long anime streaks)
  size: number;                   // knob: drop size (streak width, splash size)
  air: (t: number) => number;     // knob: sideways air speed, m/s (+ = to the right): tilts every streak
  col: RGB;                       // streak colour (screen-blended: shows on dark, vanishes on bright sky)
  warm?: (X: number, Y: number, Z: number) => boolean;    // drops passing through warm light (tinted colW)
  colW?: RGB;
  cull: (X: number, Y: number, Z: number) => boolean;       // true: this drop can't be here (under a roof...)
  land: (X: number, Z: number) => number;                   // 0 hidden, 1 ground (splash), 2 puddle (ripples)
};

const xr = (c: Cam, Z: number): [number, number] => { const z = Z - c.dz; return [c.dx + (-M - 80 - c.cx) * z / c.f, c.dx + (W + M + 80 - c.cx) * z / c.f]; };
const topY = (c: Cam, Z: number) => c.h + (c.cy + 120) * (Z - c.dz) / c.f + 0.4;

type Drop = {X: number; Y: number; Z: number; v: number; q: number; i: number};
// visit every drop of a band at time t (cycle-hashed positions)
function eachDrop(R: Rain, c: Cam, bi: number, t: number, fn: (d: Drop) => void) {
  const B = R.bands[bi], n = Math.round(B.n * R.amount), vx = R.air(t);
  for (let i = 0; i < n; i++) {
    const Z = B.z0 + (B.z1 - B.z0) * hu(R.seed, bi, i, 1), v = R.v * (B.vm ?? 1) * (0.86 + 0.28 * hu(R.seed, bi, i, 2));
    if (Z - c.dz < 0.5) continue;                                    // never inside the lens
    const Yt = topY(REST0, Z), T = Yt / v, ph = t / T + hu(R.seed, bi, i, 3), cy = Math.floor(ph), a = (ph - cy) * T;
    const [x0, x1] = xr(REST0, Z);
    const X = x0 + (x1 - x0) * hu(R.seed + bi, i, cy, 4) + vx * (a - T * 0.5);   // drift with the air
    const Y = Yt - v * a;
    if (R.cull(X, Y, Z)) continue;
    fn({X, Y, Z, v, q: hu(R.seed, bi, i, 5), i});
  }
}
const REST0: Cam = {f: 1250, cx: 960, cy: 430, h: 1.35, dx: 0, dz: 0};
// the scene's resting camera (where drops are spawned and where they land)
export function setRainRest(c: Partial<Cam>) { Object.assign(REST0, c); }

// streaks of one band. Soft (near) bands are drawn into a half-size buffer and blurred: out of focus, like a lens.
const BUF: Record<string, HTMLCanvasElement> = {};
const buf = (k: string, w: number, h: number) => { let b = BUF[k]; if (!b) { b = document.createElement('canvas'); b.width = w; b.height = h; BUF[k] = b; } return b; };
export function drawBand(g: C2, R: Rain, c: Cam, bi: number, t: number, alpha = 1) {
  const B = R.bands[bi]; if (R.amount <= 0 || B.n <= 0) return;
  const vx = R.air(t), sh0 = R.shutter * (B.sm ?? 1);
  // 3 brightness buckets x (tail, head): a streak is a dim tail and a brighter head, all batched into 6 paths
  // 3 brightness buckets x 2 tints (cool / warm in the lamp light)
  const tails: Path2D[] = [0, 1, 2, 3, 4, 5].map(() => new Path2D()), heads: Path2D[] = [0, 1, 2, 3, 4, 5].map(() => new Path2D());
  const os = B.soft ? 0.5 : 1;
  let any = false;
  eachDrop(R, c, bi, t, (d) => {
    const a = proj(c, d.X, d.Y, d.Z); if (!a) return;
    const sh = sh0 * (0.6 + 0.8 * hu(d.i, bi, 9, R.seed));
    const b = proj(c, d.X - vx * sh, d.Y + d.v * sh, d.Z)!;
    if ((a.x < -20 && b.x < -20) || (a.x > W + 20 && b.x > W + 20) || (a.y < -10 && b.y < -10) || (b.y > H + 10)) return;
    const k = Math.min(2, (d.q * 3) | 0) + (R.warm && R.warm(d.X, d.Y, d.Z) ? 3 : 0), mx = a.x + (b.x - a.x) * 0.45, my = a.y + (b.y - a.y) * 0.45;
    tails[k].moveTo(b.x * os, b.y * os); tails[k].lineTo(mx * os, my * os);
    heads[k].moveTo(mx * os, my * os); heads[k].lineTo(a.x * os, a.y * os);
    any = true;
  });
  if (!any) return;
  const wpx = B.w * R.size * LENS.s;
  const stroke = (k: C2) => {
    k.lineCap = 'round';
    for (let q = 0; q < 6; q++) {
      const [r, gg, bb] = q < 3 ? R.col : R.colW ?? R.col, al = B.a * alpha * (0.55 + 0.22 * (q % 3));
      k.lineWidth = wpx * os * 0.85; k.strokeStyle = `rgba(${r},${gg},${bb},${al * 0.42})`; k.stroke(tails[q]);
      k.lineWidth = wpx * os; k.strokeStyle = `rgba(${r},${gg},${bb},${al})`; k.stroke(heads[q]);
    }
  };
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen';
  if (!B.soft) stroke(g);
  else {
    const S = buf('soft', W / 2, H / 2), sk = S.getContext('2d')!; sk.setTransform(1, 0, 0, 1, 0, 0); sk.clearRect(0, 0, S.width, S.height);
    stroke(sk);
    g.filter = `blur(${1.6 * R.size * LENS.s}px)`; g.drawImage(S, 0, 0, W, H); g.filter = 'none';
  }
  g.restore();
}

// ---------- landings: splash crowns on the ground, ring ripples on puddles ----------
export const SPLASH_T = 0.09, RING_T = 0.75;
// knob: share of puddle landings drawn as rings (anime keeps a few crisp rings, not a carpet of them)
export const RING = {share: 0.6, size: 0.13, alpha: 1};
export function splashAt(g: C2, c: Cam, X: number, Z: number, age: number, s: number, seed: number, col: RGB, Y = 0) {
  const p = proj(c, X, Y, Z); if (!p || p.x < -30 || p.x > W + 30 || p.y > H + 20) return;
  const u = age / SPLASH_T; if (u >= 1) return;
  const sz = 0.05 * s * p.k * (0.65 + 0.5 * hu(seed, 7)), al = Math.pow(1 - u, 1.3);
  const [r, gg, b] = col, n = 3 + ((hu(seed, 8) * 3) | 0);
  g.strokeStyle = `rgba(${Math.min(255, r + 25)},${Math.min(255, gg + 20)},${Math.min(255, b + 18)},${0.9 * al})`; g.lineWidth = Math.max(0.7, sz * 0.09); g.lineCap = 'round';
  g.beginPath();
  for (let j = 0; j < n; j++) {
    const th = Math.PI * (0.18 + 0.64 * (j + hu(seed, j, 9) * 0.8) / n), vx = Math.cos(th) * sz * 1.1, vy = -Math.sin(th) * sz * 1.5;
    const x = p.x + vx * u, y = p.y + vy * u + sz * 1.9 * u * u;          // thrown up, pulled back down
    g.moveTo(x - vx * 0.12, y - (vy + sz * 3.8 * u) * 0.12); g.lineTo(x, y);
  }
  g.stroke();
  // micro-droplets thrown higher than the spikes
  g.fillStyle = `rgba(${Math.min(255, r + 30)},${Math.min(255, gg + 26)},${Math.min(255, b + 22)},${0.85 * al})`;
  for (let j = 0; j < 3; j++) { const th = Math.PI * (0.25 + 0.5 * hu(seed, j, 12)), x = p.x + Math.cos(th) * sz * 1.5 * u, y = p.y - Math.sin(th) * sz * 2.6 * u + sz * 3.2 * u * u; g.beginPath(); g.arc(x, y, Math.max(0.6, sz * 0.06), 0, Math.PI * 2); g.fill(); }
  // the little flat crown at the foot
  g.lineWidth = Math.max(0.6, sz * 0.06); g.strokeStyle = `rgba(${r},${gg},${b},${0.45 * al})`;
  g.beginPath(); g.ellipse(p.x, p.y, sz * (0.35 + 0.5 * u), sz * (0.35 + 0.5 * u) * Math.min(0.6, c.h / (Z - c.dz)), 0, Math.PI, 0); g.stroke();
}
// a ring ripple on still water: a bright ring (sky caught on the wave crest) with a dark trough just outside it,
// a second smaller ring following; both spread and fade. Foreshortened by the ground's angle to the lens.
// where a ring is at this age (shared by the ripple drawing and the reflection warp)
export function ringGeom(c: Cam, X: number, Z: number, age: number, s: number, seed: number, j = 0) {
  const p = proj(c, X, 0, Z); if (!p) return null;
  const u = age / RING_T - j * 0.14 / 1; if (u <= 0 || u >= 1) return null;
  const fs = Math.min(0.62, c.h / (Z - c.dz)), big = s * (0.85 + 0.4 * hu(seed, 3));
  const rad = (0.01 + RING.size * big * Math.pow(u, 0.6)) * p.k * (j ? 0.6 : 1), al = Math.pow(1 - u, 1.8) * (j ? 0.45 : 1);
  return {x: p.x, y: p.y, rad, fs, al, u, k: p.k, big};
}
export function ringAt(g: C2, c: Cam, X: number, Z: number, age: number, s: number, seed: number, hi: RGB, lo: RGB) {
  const p = proj(c, X, 0, Z); if (!p || p.x < -80 || p.x > W + 80 || p.y > H + 40) return;
  for (let j = 0; j < 2; j++) {
    const q = ringGeom(c, X, Z, age, s, seed, j); if (!q || q.rad < 0.8) continue;
    const {rad, fs, al, big} = q;
    const lw = Math.max(0.6, Math.min(2.4 * LENS.s, p.k * 0.0028 * big));
    // dark trough just outside the crest
    g.lineWidth = lw * 1.7; g.strokeStyle = `rgba(${lo[0]},${lo[1]},${lo[2]},${0.45 * al})`;
    g.beginPath(); g.ellipse(p.x, p.y, rad + lw * 1.3, (rad + lw * 1.3) * fs, 0, 0, Math.PI * 2); g.stroke();
    // the light-facing (upper / far) rim catches the bright sky; the near rim stays faint
    g.lineWidth = lw; g.strokeStyle = `rgba(${hi[0]},${hi[1]},${hi[2]},${0.26 * al * RING.alpha})`;
    g.beginPath(); g.ellipse(p.x, p.y, rad, rad * fs, 0, -Math.PI * 0.05, Math.PI * 1.05); g.stroke();
    g.lineWidth = lw * 1.15; g.strokeStyle = `rgba(${Math.min(255, hi[0] + 30)},${Math.min(255, hi[1] + 26)},${Math.min(255, hi[2] + 22)},${0.92 * al * RING.alpha})`;
    g.beginPath(); g.ellipse(p.x, p.y, rad, rad * fs, 0, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
  }
}
// visit every landing still "alive" (age < RING_T) for the bands that splash
export function eachLanding(R: Rain, c: Cam, t: number, fn: (X: number, Z: number, age: number, kind: number, seed: number) => void) {
  if (R.amount <= 0) return;
  R.bands.forEach((B, bi) => {
    if (!B.splash) return;
    const n = Math.round(B.n * R.amount);
    for (let i = 0; i < n; i++) {
      const Z = B.z0 + (B.z1 - B.z0) * hu(R.seed, bi, i, 1), v = R.v * (0.86 + 0.28 * hu(R.seed, bi, i, 2));
      const Yt = topY(REST0, Z), T = Yt / v, ph = t / T + hu(R.seed, bi, i, 3), cy = Math.floor(ph), a = (ph - cy) * T;
      const [x0, x1] = xr(REST0, Z);
      for (let k = 1; k < 8; k++) {
        const age = a + (k - 1) * T; if (age >= RING_T) break;
        const cc = cy - k, vx = R.air(t - age);
        const X = x0 + (x1 - x0) * hu(R.seed + bi, i, cc, 4) + vx * T * 0.5;
        const kind = R.land(X, Z); if (!kind) continue;
        if (kind !== 2 && age >= SPLASH_T) continue;
        if (kind === 2 && hu(i, cc, bi, 11) > RING.share) continue;
        fn(X, Z, age, kind, (i * 131 + cc * 7 + bi * 977) | 0);
      }
    }
  });
}

// ---------- drips: water gathering on an edge, swelling into a bead, letting go ----------
export type Drip = {X: number; Y: number; Z: number; per: number; ph: number; stream?: number};
const G = 9.8;
// returns the landing ages too (for splashes / rings), via fn
export function drawDrips(g: C2, c: Cam, D: Drip[], t: number, col: RGB, s: number, land?: (X: number, Z: number, age: number, seed: number) => void) {
  const [r, gg, b] = col;
  for (let j = 0; j < D.length; j++) {
    const d = D[j], p = proj(c, d.X, d.Y, d.Z); if (!p || p.x < -40 || p.x > W + 40) continue;
    if (d.stream) {
      // a steady trickle from a low point of the edge: a thin bright ribbon with beads running down it
      // falling water speeds up, so the thread thins and breaks into beads lower down
      const q = proj(c, d.X, 0, d.Z)!, wv = Math.max(0.7, 0.0045 * d.stream * p.k);
      g.lineCap = 'round';
      const sg = g.createLinearGradient(0, p.y, 0, q.y); sg.addColorStop(0, `rgba(${r},${gg},${b},0.34)`); sg.addColorStop(0.45, `rgba(${r},${gg},${b},0.15)`); sg.addColorStop(1, `rgba(${r},${gg},${b},0.03)`);
      g.strokeStyle = sg; g.lineWidth = wv; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      g.fillStyle = `rgba(${r},${gg},${b},0.36)`;
      for (let n = 0; n < 9; n++) {
        const u = ((t * 1.35 + n / 9 + j * 0.13) % 1), yy = p.y + (q.y - p.y) * u * u, rr = wv * (0.6 + 0.9 * u);
        g.beginPath(); g.ellipse(p.x + (q.x - p.x) * u * u, yy, rr * 0.7, rr * (1.2 + 3 * u), 0, 0, Math.PI * 2); g.fill();
      }
      if (land) for (let k = 0; k < 3; k++) land(d.X, d.Z, ((t * 7 + k / 3 + j * 0.37) % 1) * 0.35, j * 31 + k + Math.floor(t * 7));
      continue;
    }
    const fall = Math.sqrt(2 * d.Y / G);                       // seconds from the edge to the ground
    // each cycle lets go at its own moment (irregular, never a metronome)
    const tt = t + d.ph * d.per, cyc = Math.floor(tt / d.per), u0 = tt - cyc * d.per;
    const rel = d.per * (0.45 + 0.55 * hu(j, cyc, 21)), relP = d.per * (0.45 + 0.55 * hu(j, cyc - 1, 21));
    const swell = u0 < rel ? u0 / rel : Math.min(1, (u0 - rel) / d.per) * 0.3;
    const age = u0 < rel ? u0 + d.per - relP : u0 - rel;         // time since the last drop let go
    // the bead hanging on the edge
    const br = (0.0025 + 0.007 * swell * s) * p.k;
    if (br > 0.5) {
      g.fillStyle = `rgba(${r},${gg},${b},${0.16 + 0.26 * swell})`;
      g.beginPath(); g.ellipse(p.x, p.y + br * (0.6 + 0.5 * swell), br * 0.85, br * (1 + 0.45 * swell), 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgba(255,250,240,${0.45 * swell})`; g.beginPath(); g.arc(p.x - br * 0.3, p.y + br * 0.45, br * 0.3, 0, Math.PI * 2); g.fill();
    }
    // the falling drop: a heavy bead with a short motion streak and a bright glint of the sky / the lamps
    if (age < fall) {
      const y = d.Y - 0.5 * G * age * age, vy = G * age, a = proj(c, d.X, y, d.Z), bb2 = proj(c, d.X, y + vy / 40 + 0.01, d.Z);
      if (a && bb2) {
        const rr = Math.max(0.9, 0.0065 * s * p.k);
        const mb = g.createLinearGradient(bb2.x, bb2.y, a.x, a.y); mb.addColorStop(0, `rgba(${r},${gg},${b},0)`); mb.addColorStop(1, `rgba(${r},${gg},${b},0.42)`);
        g.strokeStyle = mb; g.lineWidth = rr * 1.4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(bb2.x, bb2.y); g.lineTo(a.x, a.y); g.stroke();
        g.fillStyle = `rgba(${r},${gg},${b},0.48)`; g.beginPath(); g.ellipse(a.x, a.y, rr * 0.9, rr * 1.25, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(14,22,26,0.4)'; g.lineWidth = Math.max(0.6, rr * 0.28); g.beginPath(); g.ellipse(a.x, a.y, rr * 0.8, rr * 1.15, 0, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
        g.fillStyle = 'rgba(255,250,240,0.85)'; g.beginPath(); g.arc(a.x - rr * 0.3, a.y - rr * 0.35, Math.max(0.8, rr * 0.45), 0, Math.PI * 2); g.fill();
      }
    } else if (land) land(d.X, d.Z, age - fall, j * 17 + (u0 < rel ? cyc - 1 : cyc));
  }
}
