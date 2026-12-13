// Single-tree / small-scene wind shots with the hillside engine: one tree in the gust, three wind classes side by side,
// a jelly-warp (fake) vs layered (real) comparison, the wind layers switched on in turn, a cloth bush, leaf clusters
// stiff vs rippling, a low grass close-up, and an autumn scene. All 1920 x 1080, 30 fps. Comps: WindScene-<key>.
import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {plant, drawTree, HTree, Look, WMASK} from './hillside/trees';
import {makeBlades, drawBlades, Blade} from './hillside/grass';
import {buildTree} from './tree/paintTree2';
import {SPECIES} from './tree/species';
import {W, H} from './hillside/wind';

type C2 = CanvasRenderingContext2D;
const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const LOOK: Look = {filter: 'brightness(0.97)', hz: 0, hzCol: '#d3e8e6', blur: 0};

export type TreeSpec = {id: string; seed: number; x: number; base: number; scale: number; girth?: number};
export type WindMode = 'plain' | 'jelly' | 'layers' | 'cloth' | 'leafcloth' | 'grass';
export type WindClipProps = {mode: WindMode; trees: TreeSpec[]; t0: number; zoom?: {cx: number; cy: number; s: number}; horizon?: number; warm?: number};

// sky, a hazy hill, the ground and a band of grass in the same palette as the hillside
type Set = {bg: HTMLCanvasElement; blades: Blade[]; trees: HTree[]; flat?: HTMLCanvasElement};
const CACHE = new Map<string, Set>();
function backdrop(hor: number) {
  const c = mk(W, H), g = c.getContext('2d')!;
  const sk = g.createLinearGradient(0, 0, 0, hor);
  sk.addColorStop(0, '#1b5fbe'); sk.addColorStop(0.4, '#4c98dc'); sk.addColorStop(0.78, '#9fd3e6'); sk.addColorStop(1, '#e8f2dc');
  g.fillStyle = sk; g.fillRect(0, 0, W, hor + 4);
  const sg = g.createRadialGradient(330, 150, 0, 330, 150, 520); sg.addColorStop(0, 'rgba(255,244,210,0.35)'); sg.addColorStop(1, 'rgba(255,244,210,0)');
  g.fillStyle = sg; g.fillRect(0, 0, W, hor);
  g.fillStyle = '#9fbccc'; g.beginPath(); g.moveTo(0, hor);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, hor - 34 - 18 * Math.sin(x * 0.003 + 1) - 8 * Math.sin(x * 0.011));
  g.lineTo(W, hor); g.closePath(); g.fill();
  const gr = g.createLinearGradient(0, hor, 0, H); gr.addColorStop(0, '#a9cf6e'); gr.addColorStop(0.35, '#7fb851'); gr.addColorStop(1, '#3d7534');
  g.fillStyle = gr; g.fillRect(0, hor, W, H - hor);
  return c;
}
function setFor(P: WindClipProps): Set {
  const key = JSON.stringify(P);
  if (CACHE.has(key)) return CACHE.get(key)!;
  CACHE.clear();
  const hor = P.horizon ?? 760;
  const grassy = P.mode === 'grass';
  const blades = makeBlades(grassy
    ? {seed: 31, w: W + 40, y0: hor - 10, y1: H + 10, n: 5200, size0: 18, size1: 150, par: () => 0, hz: 0.05}
    : {seed: 30, w: W + 40, y0: hor - 4, y1: H + 6, n: 3200, size0: 8, size1: 46, par: () => 0, hz: 0.06});
  const trees = P.trees.map((s) => plant(s.id, s.seed, s.x, s.base, s.scale, 0, LOOK, 1, s.girth ? {girth: s.girth} : undefined));
  const out: Set = {bg: backdrop(hor), blades, trees};
  // the jelly fake: the whole finished tree as one picture, warped as a unit
  if (P.mode === 'jelly' && P.trees[0]) { const s = P.trees[0]; out.flat = buildTree(s.seed, s.girth ? {...SPECIES[s.id], girth: s.girth} : SPECIES[s.id]); }
  CACHE.set(key, out);
  return out;
}

function jellyTree(g: C2, flat: HTMLCanvasElement, x: number, base: number, scale: number, t: number) {
  // every row of the picture slides sideways on one big sine: the trunk bends like rubber, the crown wobbles
  const m = 620 * scale / 818, S = flat.width / 720;
  for (let sy = 0; sy < flat.height; sy += 3) {
    const v = sy / S, f = Math.max(0, (1066 - v) / 900);
    const dx = (70 * f * f * Math.sin(t * 2.6 - f * 1.2) + 16 * f * Math.sin(t * 5.1 + f * 3)) * m;
    g.drawImage(flat, 0, sy, flat.width, 3, x - 337 * m + dx, base + (v - 1066) * m, 720 * m, 3 / S * m + 0.6);
  }
}

export const WindClip: React.FC<WindClipProps> = (P) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useCurrentFrame(), {fps} = useVideoConfig();
  useLayoutEffect(() => {
    const c = ref.current; if (!c) return;
    const g = c.getContext('2d')!, S = setFor(P), tc = frame / fps, t = P.t0 + tc;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    if (P.zoom) { g.translate(W / 2, H / 2); g.scale(P.zoom.s, P.zoom.s); g.translate(-P.zoom.cx, -P.zoom.cy); }
    g.drawImage(S.bg, 0, 0);
    const hor = P.horizon ?? 760;
    // cloth bush: only blades rooted in front of the bush's base may cover it (user 7 Dec: no grass on top of the bush)
    const cut = P.mode === 'cloth' && P.trees[0] ? P.trees[0].base + 6 : hor + 40;
    const back = S.blades.filter((b) => b.y < cut), front = S.blades.filter((b) => b.y >= cut);
    drawBlades(g, back, t, 0, 0);
    const reset = () => { WMASK.lean = 1; WMASK.limb = 1; WMASK.leaf = 1; WMASK.cloth = 1; };
    if (P.mode === 'jelly') {
      // left half: the fake (whole picture warped); right half: the real layered wind
      const [a, b] = S.trees;
      g.save(); g.beginPath(); g.rect(0, 0, W / 2, H); g.clip(); jellyTree(g, S.flat!, P.trees[0].x, P.trees[0].base, P.trees[0].scale, t); g.restore();
      g.save(); g.beginPath(); g.rect(W / 2, 0, W / 2, H); g.clip(); drawTree(g, b ?? a, t, 0, 0); g.restore();
    } else if (P.mode === 'layers') {
      // 0-2.6 s trunk lean only; 2.6-5.3 s + branches bending; then + leaves fluttering and rippling
      WMASK.limb = tc < 2.6 ? 0 : 1; WMASK.leaf = tc < 5.3 ? 0 : 1; WMASK.cloth = tc < 5.3 ? 0 : 1;
      WMASK.lean = 1.6;                                    // a touch more lean so the first layer reads on its own
      for (const T of S.trees) drawTree(g, T, t, 0, 0);
      reset();
    } else if (P.mode === 'leafcloth') {
      // the same close-up twice: left stiff clusters (no ripple, no sway), right the real ripple
      const [a, b] = S.trees;
      g.save(); g.beginPath(); g.rect(0, 0, W / 2, H); g.clip(); WMASK.cloth = 0; WMASK.leaf = 0.35; drawTree(g, a, t, 0, 0); reset(); g.restore();
      g.save(); g.beginPath(); g.rect(W / 2, 0, W / 2, H); g.clip(); drawTree(g, b, t, 0, 0); g.restore();
    } else {
      for (const T of S.trees) drawTree(g, T, t, 0, 0);
    }
    drawBlades(g, front, t, 0, 0);
    if (P.mode === 'jelly' || P.mode === 'leafcloth') { g.fillStyle = 'rgba(255,252,240,0.9)'; g.fillRect(W / 2 - 2, 0, 4, H); }
    // a light grade so the clips sit with the hillside: warm lights, cool shade, soft vignette
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = `rgba(255,${212 - 40 * (P.warm ?? 0)},140,${0.2 + 0.35 * (P.warm ?? 0)})`; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.08); v.addColorStop(0, 'rgba(15,30,30,0)'); v.addColorStop(1, 'rgba(8,20,18,0.28)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
  }, [frame, fps, P]);
  return <AbsoluteFill style={{backgroundColor: '#000'}}><canvas ref={ref} width={W} height={H} style={{width: W, height: H}} /></AbsoluteFill>;
};

// the clip list (id -> props, seconds). The gust peaks around t 7.5 at screen centre.
const T1 = (id: string, seed: number, scale: number, girth?: number): TreeSpec => ({id, seed, x: 960, base: 1010, scale, girth});
export const WIND_CLIPS: Record<string, {p: WindClipProps; sec: number}> = {
  poplar: {p: {mode: 'plain', trees: [T1('poplar', 1, 1.25)], t0: 5.2}, sec: 4},
  oak: {p: {mode: 'plain', trees: [T1('oak', 2, 1.25, 1.9)], t0: 5.2}, sec: 4},
  pine: {p: {mode: 'plain', trees: [T1('pine', 2, 1.3)], t0: 5.2}, sec: 4},
  trio: {p: {mode: 'plain', trees: [{id: 'poplar', seed: 1, x: 380, base: 1000, scale: 1.05}, {id: 'oak', seed: 2, x: 960, base: 1010, scale: 1.05, girth: 1.9}, {id: 'pine', seed: 2, x: 1540, base: 1000, scale: 1.1}], t0: 4.6}, sec: 8},
  branch: {p: {mode: 'plain', trees: [{id: 'oak', seed: 2, x: 700, base: 1060, scale: 1.5, girth: 1.9}], t0: 5.6, zoom: {cx: 980, cy: 420, s: 2.1}}, sec: 4},
  jelly: {p: {mode: 'jelly', trees: [{id: 'oak', seed: 2, x: 480, base: 1010, scale: 1.0, girth: 1.9}, {id: 'oak', seed: 2, x: 1440, base: 1010, scale: 1.0, girth: 1.9}], t0: 5.0}, sec: 6},
  layers: {p: {mode: 'layers', trees: [T1('oak', 2, 1.3, 1.9)], t0: 5.0}, sec: 8},
  cloth: {p: {mode: 'cloth', trees: [{id: 'shrub', seed: 1, x: 960, base: 1000, scale: 1.9}], t0: 5.6}, sec: 6},
  leafcloth: {p: {mode: 'leafcloth', trees: [{id: 'oak', seed: 2, x: 700, base: 1700, scale: 2.6}, {id: 'oak', seed: 2, x: 1660, base: 1700, scale: 2.6}], t0: 6.0}, sec: 5},
  grass: {p: {mode: 'grass', trees: [], t0: 5.0, horizon: 560}, sec: 6},
  // the same engine with the season switched to autumn (autumn, red maple, faded species + a dry shrub, warmer grade)
  autumn: {p: {mode: 'plain', warm: 1, trees: [{id: 'faded', seed: 3, x: 1540, base: 990, scale: 0.95}, {id: 'autumn', seed: 2, x: 420, base: 1000, scale: 1.05}, {id: 'rust', seed: 1, x: 980, base: 1010, scale: 1.1}, {id: 'shrubDry', seed: 2, x: 1260, base: 1030, scale: 1.3}], t0: 4.8}, sec: 7},
};
