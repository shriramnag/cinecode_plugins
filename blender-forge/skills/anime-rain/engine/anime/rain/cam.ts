// The rain engine's camera: a pinhole camera over a ground plane (metres: X right, Y up, Z away from the lens).
// Everything in a rain scene has a real depth Z, so one camera move gives every layer, raindrop, splash and ripple
// the right parallax. Flat things painted once "at rest" are moved per frame with xf(): a layer at depth Z slides
// by f*dx/Z when the camera trucks and grows by Z/(Z-dz) when it pushes in.
//   - ground: cut into thin rows, each row at its own depth   Z = f*h / (y - cy)
//   - a wall going away from the lens: cut into thin columns   Z = f*X / (x - cx)
export const W = 1920, H = 1080;
export const M = 240;                         // paint margin left and right of the frame (camera truck room)
export type Cam = {f: number; cx: number; cy: number; h: number; dx: number; dz: number};
export const REST: Cam = {f: 1250, cx: 960, cy: 430, h: 1.35, dx: 0, dz: 0};
// a scene may set its own resting camera before it paints (the pond: higher eye, lower horizon)
export function setRest(c: Partial<Cam>) { Object.assign(REST, c); }

export type P2 = {x: number; y: number; k: number};
export function proj(c: Cam, X: number, Y: number, Z: number): P2 | null {
  const z = Z - c.dz; if (z < 0.08) return null;
  const k = c.f / z; return {x: c.cx + (X - c.dx) * k, y: c.cy - (Y - c.h) * k, k};
}
// rest projection into paint-canvas coordinates (x shifted by the margin M)
export function pr(X: number, Y: number, Z: number): [number, number] {
  const k = REST.f / Z; return [REST.cx + X * k + M, REST.cy - (Y - REST.h) * k];
}
export const kAt = (Z: number) => REST.f / Z;                     // px per metre at depth Z
export const groundY = (Z: number) => REST.cy + REST.f * REST.h / Z;
export const rowZ = (y: number) => y <= REST.cy + 1.5 ? 1e4 : REST.f * REST.h / (y - REST.cy);
export const colZ = (x: number, X: number) => { const d = x - REST.cx; return d <= REST.f * X / 400 ? 400 : REST.f * X / d; };

// transform of something painted at rest at depth Z: [scale, tx, ty] (apply after an outer scale os)
export function xf(c: Cam, Z: number): [number, number, number] {
  const z = Math.max(0.1, Z - c.dz);
  if (c.f === REST.f && c.h === REST.h) { const s = Z / z; return [s, c.cx - c.cx * s - c.f * c.dx / z, c.cy - c.cy * s]; }
  // general camera (a lens crop / another eye height): the rest point (x, y) at depth Z re-projected through c
  const s = (c.f / REST.f) * Z / z;
  return [s, c.cx - REST.cx * s - c.f * c.dx / z, c.cy - REST.cy * s - (REST.h - c.h) * c.f / z];
}
/** the lens crop in use (a scene sets it per frame): screen-space strokes scale with it so a close-up stays crisp */
export const LENS = {s: 1};
/** how far a mirrored layer has folded down about its waterline (1 = a true reflection; a teaching scene animates it) */
export const FLIPK = {k: 1};
type C2 = CanvasRenderingContext2D;
export function setXf(g: C2, c: Cam, Z: number, os = 1, flipAbout?: number) {
  const [s, tx, ty] = xf(c, Z);
  if (flipAbout === undefined) g.setTransform(s * os, 0, 0, s * os, (tx - M * s) * os, ty * os);
  else { const d = 1 - 2 * FLIPK.k; g.setTransform(s * os, 0, 0, d * s * os, (tx - M * s) * os, (ty + (1 - d) * s * flipAbout) * os); }
}
// a flat sprite / layer at one depth
export function drawAt(g: C2, c: Cam, src: CanvasImageSource, Z: number, os = 1) { setXf(g, c, Z, os); g.drawImage(src, 0, 0); }
// the ground: horizontal rows, each at its own depth (rows above the horizon move like the far distance)
export function drawRows(g: C2, c: Cam, src: HTMLCanvasElement, y0 = REST.cy - 40, y1 = H, step = 6, os = 1) {
  for (let y = y0; y < y1; y += step) {
    const h = Math.min(step, y1 - y); setXf(g, c, rowZ(y + h / 2), os);
    g.drawImage(src, 0, y, src.width, h + 1, 0, y, src.width, h + 1);
  }
}
// a wall / eave running away from the lens on the right of the frame, lying in the plane x = X: vertical columns
export function drawCols(g: C2, c: Cam, src: HTMLCanvasElement, X: number, step = 6, os = 1, flip?: (Z: number) => number) {
  const x0 = REST.cx + M + 2;
  for (let x = x0; x < src.width; x += step) {
    const w = Math.min(step, src.width - x), Z = colZ(x - M + w / 2, X);
    setXf(g, c, Z, os, flip ? flip(Z) : undefined);
    g.drawImage(src, x, 0, w + 1, src.height, x, 0, w + 1, src.height);
  }
}
