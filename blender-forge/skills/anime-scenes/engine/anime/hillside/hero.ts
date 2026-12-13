// The hero tree's props: surface roots gripping the knoll (the trunk's girth flare does the rest).
// (A rope swing on an overhanging limb was tried and removed by the user, 2026-12-07.)
import {HTree} from './trees';

type C2 = CanvasRenderingContext2D;
const TB = {x: 337, y: 1066};
// brown bark (matches the hero's 'brown' ramp): lit, light, mid, shade, deep
const BK = ['#b89e84', '#9c826a', '#6e5a4c', '#4a3636', '#2e2228'];

export function attachHero(T: HTree) {
  T.extra = (g: C2, x: number) => {
    const m = T.m, X = (u: number) => x + (u - TB.x) * m, Y = (v: number) => T.base + (v - TB.y) * m;
    // roots gripping the knoll: flared, lit on the sun (left) side
    const roots: [number, number, number, number][] = [[-1, 150, 1074, 26], [-1, 104, 1082, 22], [1, 92, 1082, 22], [1, 128, 1074, 18]];
    for (const [sd, reach, vy, w] of roots) {
      const sx0 = TB.x + sd * 40, ex = TB.x + sd * reach, cx = TB.x + sd * reach * 0.62, cy = 1068;
      const N = 14, up: [number, number][] = [], dn: [number, number][] = [];
      for (let k = 0; k <= N; k++) {
        const s = k / N, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
        const px = a * sx0 + b * cx + c * ex, py = a * 1050 + b * cy + c * vy, ww = w * Math.pow(1 - s, 1.2) + 1.5;
        up.push([X(px), Y(py - ww * 0.55)]); dn.push([X(px), Y(py + ww * 0.45)]);
      }
      g.fillStyle = BK[3]; g.beginPath(); up.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); [...dn].reverse().forEach(([a, b]) => g.lineTo(a, b)); g.closePath(); g.fill();
      g.strokeStyle = BK[4]; g.lineWidth = Math.max(1, 2.4 * m); g.beginPath(); dn.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke();
      g.strokeStyle = sd < 0 ? BK[1] : BK[2]; g.lineWidth = Math.max(1, 4 * m); g.lineCap = 'round';
      g.beginPath(); up.forEach(([a, b], i) => i ? g.lineTo(a, b + 1.2 * m) : g.moveTo(a, b + 1.2 * m)); g.stroke();
    }
  };
}
