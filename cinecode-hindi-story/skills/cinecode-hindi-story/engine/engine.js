// Story engine: renders SHORT/story.json as a moving 3D scene, one deterministic frame at a time.
// window.__ready resolves when every texture and font is loaded; window.renderFrame(t) draws time t (seconds).
import * as THREE from "three";

const W = 1920, H = 1080;
const $ = (id) => document.getElementById(id);

// ---------- helpers
function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const EASE = {
  linear: (k) => k,
  in: (k) => k * k * k,
  out: (k) => 1 - Math.pow(1 - k, 3),
  inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  inOutCubic: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  smooth: (k) => k * k * (3 - 2 * k),
};
const ease = (name, k) => (EASE[name] || EASE.inOut)(clamp(k, 0, 1));
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

const loader = new THREE.TextureLoader();
const texCache = new Map();
function tex(url, repeat) {
  const key = url + (repeat ? repeat.join("x") : "");
  if (texCache.has(key)) return texCache.get(key);
  const p = new Promise((res, rej) => loader.load("/" + url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    res(t);
  }, undefined, () => rej(new Error("texture not found: " + url))));
  texCache.set(key, p);
  return p;
}
function canvasTex(draw, w = 256, h = 256) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const softDot = canvasTex((g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,0.6)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, w, h);
}, 64, 64);
const blobShadow = canvasTex((g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, "rgba(0,0,0,0.55)"); r.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = r; g.fillRect(0, 0, w, h);
}, 128, 128);

// ---------- scene building
async function buildShot(shot, story) {
  const scene = new THREE.Scene();
  const fogC = new THREE.Color(shot.fog?.color || "#9aa7b5");
  if (shot.fog) scene.fog = new THREE.Fog(fogC, shot.fog.near ?? 30, shot.fog.far ?? 200);
  const tint = new THREE.Color(shot.tint || "#ffffff");
  const items = [];

  // sky: gradient dome + optional far image plane
  const sky = shot.sky || {};
  const grad = sky.gradient || ["#6f8fb8", "#d9c3a0"];
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false,
      map: canvasTex((g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h);
        l.addColorStop(0, grad[0]); l.addColorStop(0.5, grad[1] || grad[0]); l.addColorStop(1, grad[2] || grad[1] || grad[0]);
        g.fillStyle = l; g.fillRect(0, 0, w, h); }, 8, 256) }));
  dome.renderOrder = -10; scene.add(dome);
  if (sky.image) {
    const t = await tex(sky.image);
    const d = sky.distance ?? 500, wdt = sky.width ?? 1600;
    const hgt = wdt * t.image.height / t.image.width;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wdt, hgt),
      new THREE.MeshBasicMaterial({ map: t, fog: false, depthWrite: false, color: tint }));
    m.position.set(sky.x ?? 0, (sky.y ?? hgt * 0.32), -d); m.rotation.y = sky.rotY ?? 0;
    m.renderOrder = -9; scene.add(m);
    items.push({ obj: m, kind: "sky", spec: sky });
  }

  // ground / water
  if (shot.ground) {
    const g = shot.ground;
    const size = g.size || [400, 400];
    const mat = new THREE.MeshBasicMaterial({ color: tint });
    if (g.texture) mat.map = await tex(g.texture, g.repeat || [40, 40]);
    else mat.color = new THREE.Color(g.color || "#5b6b3a").multiply(tint);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), mat);
    m.rotation.x = -Math.PI / 2; m.position.y = g.y ?? 0;
    scene.add(m);
    items.push({ obj: m, kind: "ground", spec: g });
  }

  // layers: fixed textured planes (buildings, hills, walls, tree lines)
  for (const L of shot.layers || []) {
    const t = await tex(L.image);
    const aspect = t.image.width / t.image.height;
    const h = L.height ?? (L.width ? L.width / aspect : 10), w = L.width ?? h * aspect;
    const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.02,
      color: new THREE.Color(L.tint || "#ffffff").multiply(tint), opacity: L.opacity ?? 1, side: THREE.DoubleSide }));
    m.position.copy(v3(L.pos || [0, 0, -50])); m.rotation.y = (L.rotY || 0) * Math.PI / 180;
    if (L.flip) m.scale.x = -1;
    scene.add(m);
    items.push({ obj: m, kind: "layer", spec: L, base: m.position.clone() });
  }

  // sprites: cutouts that stand on the ground and turn to the camera
  for (const S of shot.sprites || []) {
    const t = await tex(S.image);
    const aspect = t.image.width / t.image.height;
    const h = S.height ?? 1.8, w = h * aspect;
    const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.03,
      color: new THREE.Color(S.tint || "#ffffff").multiply(tint), side: THREE.DoubleSide }));
    const grp = new THREE.Group(); grp.add(m);
    grp.position.copy(v3(S.pos || [0, 0, 0]));
    if (S.shadow !== false) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.1, w * 0.45),
        new THREE.MeshBasicMaterial({ map: blobShadow, transparent: true, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = 0.01 - (S.pos?.[1] || 0) + (shot.ground?.y ?? 0);
      grp.add(sh);
    }
    scene.add(grp);
    items.push({ obj: grp, mesh: m, kind: "sprite", spec: S, base: grp.position.clone(), flip: !!S.flip });
  }

  // particles
  for (const P of [].concat(shot.particles || [])) {
    const n = P.count ?? 300, area = P.area || [40, 15, 40], c = P.center || [0, 0, 0];
    const r = rng((story.seed || 1) * 977 + n);
    const base = new Float32Array(n * 3), vel = new Float32Array(n * 3), ph = new Float32Array(n);
    const preset = {
      dust: { v: [0.15, 0.05, 0.1], size: 0.06, color: "#ffe9c4", op: 0.55 },
      embers: { v: [0.2, 1.2, 0.2], size: 0.07, color: "#ff9a3c", op: 0.9 },
      fireflies: { v: [0.3, 0.2, 0.3], size: 0.12, color: "#d8ff7a", op: 0.9 },
      rain: { v: [0.3, -14, 0.0], size: 0.05, color: "#c9d6e6", op: 0.5 },
      snow: { v: [0.3, -0.8, 0.2], size: 0.09, color: "#ffffff", op: 0.85 },
      mist: { v: [0.4, 0.02, 0.1], size: 6.0, color: "#dfe6ee", op: 0.08 },
      sparks: { v: [1.5, 2.5, 1.5], size: 0.05, color: "#fff1b0", op: 1.0 },
    }[P.type || "dust"];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        base[i * 3 + k] = c[k] + (r() - 0.5) * area[k] + (k === 1 ? area[1] / 2 : 0);
        const sign = preset.v[k] < 0 ? 1 : (r() < 0.5 ? -1 : 1);
        vel[i * 3 + k] = preset.v[k] * (0.6 + 0.8 * r()) * (k === 1 && preset.v[k] !== 0 ? 1 : sign);
      }
      ph[i] = r() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const mat = new THREE.PointsMaterial({ map: softDot, size: P.size ?? preset.size, color: P.color || preset.color,
      transparent: true, opacity: P.opacity ?? preset.op, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    items.push({ obj: pts, kind: "particles", spec: P, base, vel, ph, area, c, type: P.type || "dust" });
  }
  return { shot, scene, items };
}

// ---------- animation
function keyframes(path, t, key, easeName) {
  if (!path?.length) return null;
  if (t <= path[0].t) return path[0][key];
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    if (t <= b.t) {
      const k = ease(b.ease || easeName || "inOut", (t - a.t) / Math.max(1e-6, b.t - a.t));
      const va = a[key], vb = b[key];
      return Array.isArray(va) ? va.map((x, j) => lerp(x, vb[j], k)) : lerp(va, vb, k);
    }
  }
  return path[path.length - 1][key];
}

function animateItems(S, lt, cam) {
  for (const it of S.items) {
    const s = it.spec;
    if (it.kind === "sprite" || it.kind === "layer") {
      const o = it.obj;
      const p = s.path ? keyframes(s.path, lt, "pos") : null;
      if (p) o.position.set(p[0], p[1], p[2]); else o.position.copy(it.base);
      let sx = it.flip ? -1 : 1, sy = 1, rz = 0, op = s.opacity ?? 1;
      for (const a of [].concat(s.anim || [])) {
        const f = a.freq ?? 1, amp = a.amp ?? 0.03, w = 2 * Math.PI * f * lt + (a.phase || 0);
        if (a.type === "bob") o.position.y += Math.abs(Math.sin(w)) * amp;
        if (a.type === "walk") { o.position.y += Math.abs(Math.sin(w)) * amp; rz += Math.sin(w) * 0.03; }
        if (a.type === "sway") rz += Math.sin(w) * (a.deg ?? 2) * Math.PI / 180;
        if (a.type === "breathe") sy *= 1 + Math.sin(w) * amp;
        if (a.type === "pulse") { const k = 1 + Math.sin(w) * amp; sx *= k; sy *= k; }
        if (a.type === "flicker") op *= 1 - amp * (0.5 + 0.5 * Math.sin(w) * Math.sin(w * 2.3 + 1));
        if (a.type === "appear") { const k = clamp((lt - (a.at ?? 0)) / (a.dur ?? 0.35), 0, 1);
          const pop = k < 1 ? (k < 0.7 ? lerp(0.6, 1.08, k / 0.7) : lerp(1.08, 1, (k - 0.7) / 0.3)) : 1;
          sx *= pop; sy *= pop; op *= Math.min(1, k * 3); }
        if (a.type === "vanish") { const k = clamp((lt - (a.at ?? 0)) / (a.dur ?? 0.35), 0, 1); op *= 1 - k; }
      }
      const tgt = it.mesh || o;
      tgt.scale.set(sx, sy, 1); tgt.rotation.z = rz;
      (tgt.material || {}).opacity = op;
      if (it.kind === "sprite" && s.billboard !== false) {
        it.obj.rotation.y = Math.atan2(cam.position.x - o.position.x, cam.position.z - o.position.z);
      }
    } else if (it.kind === "ground" && s.flow) {
      const m = it.obj.material.map; if (m) { m.offset.x = s.flow[0] * lt; m.offset.y = s.flow[1] * lt; }
    } else if (it.kind === "particles") {
      const pos = it.obj.geometry.attributes.position.array;
      const n = pos.length / 3;
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) {
          const lo = it.c[k] - it.area[k] / 2 + (k === 1 ? it.area[1] / 2 : 0);
          let x = it.base[i * 3 + k] + it.vel[i * 3 + k] * lt;
          if (it.type === "fireflies" || it.type === "dust" || it.type === "mist")
            x += Math.sin(lt * 0.7 + it.ph[i] + k) * 0.4;
          x = lo + ((((x - lo) % it.area[k]) + it.area[k]) % it.area[k]);
          pos[i * 3 + k] = x;
        }
      }
      it.obj.geometry.attributes.position.needsUpdate = true;
      if (it.type === "fireflies" || it.type === "embers")
        it.obj.material.opacity = (s.opacity ?? 0.9) * (0.75 + 0.25 * Math.sin(lt * 6));
    }
  }
}

function cameraAt(shot, lt, cam) {
  const c = shot.camera || {};
  const dur = shot.end - shot.start;
  let pos, look, fov;
  if (c.path) {
    pos = keyframes(c.path, lt, "pos"); look = keyframes(c.path, lt, "look");
    fov = keyframes(c.path.filter((p) => p.fov != null), lt, "fov") ?? 40;
  } else {
    const k = ease(c.ease || "inOut", lt / dur);
    const f = c.from || { pos: [0, 1.6, 8], look: [0, 1.4, 0], fov: 40 }, to = c.to || f;
    pos = f.pos.map((x, i) => lerp(x, to.pos[i], k));
    look = (f.look || [0, 1.4, 0]).map((x, i) => lerp(x, (to.look || f.look || [0, 1.4, 0])[i], k));
    fov = lerp(f.fov ?? 40, to.fov ?? f.fov ?? 40, k);
  }
  if (c.orbit) { // orbit around look point: degrees over the whole shot
    const a = (c.orbit.from ?? 0) + ((c.orbit.to ?? 30) - (c.orbit.from ?? 0)) * ease(c.ease || "inOut", lt / dur);
    const r = Math.hypot(pos[0] - look[0], pos[2] - look[2]), ar = a * Math.PI / 180;
    pos = [look[0] + Math.sin(ar) * r, pos[1], look[2] + Math.cos(ar) * r];
  }
  const sh = c.shake || 0;
  if (sh) {
    const s1 = Math.sin(lt * 13.1) * Math.sin(lt * 7.3 + 1), s2 = Math.sin(lt * 11.7 + 2) * Math.sin(lt * 5.9);
    pos = [pos[0] + s1 * sh, pos[1] + s2 * sh, pos[2]];
  }
  cam.position.set(pos[0], pos[1], pos[2]);
  cam.fov = fov; cam.updateProjectionMatrix();
  cam.lookAt(look[0], look[1], look[2]);
  if (c.roll) cam.rotateZ(c.roll * Math.PI / 180);
}

// ---------- captions & titles
let CAPS = [], capCfg = {};
function drawCaptions(t, shot) {
  const box = $("captions");
  if (capCfg.enabled === false) { box.innerHTML = ""; return; }
  const c = CAPS.find((x) => t >= x.start && t < x.end);
  if (!c) { box.innerHTML = ""; return; }
  const fps = window.__fps || 30;
  const f = Math.floor((t - c.start) * fps + 1e-6);
  const pop = [0.8, 1.08, 1.03, 1.0][Math.min(f, 3)];
  const y = shot.caption_y ?? capCfg.y ?? 0.84;
  const size = capCfg.size ?? 76;
  let active = -1; // exactly one highlighted word: the last one that has started
  c.words.forEach((w, k) => { if (t >= w.start) active = k; });
  const words = c.words.map((w, k) => {
    const on = capCfg.highlight !== false && k === active;
    return `<span class="w${on ? " on" : ""}">${w.text}</span>`;
  }).join(" ");
  box.innerHTML = `<div class="cap" style="top:${y * H}px;font-size:${size}px;transform:translateY(-50%) scale(${pop})"><span class="in">${words}</span></div>`;
}
function drawTitles(t, titles) {
  const box = $("titles");
  const out = [];
  for (const T of titles || []) {
    if (t < T.start || t >= T.end) continue;
    const k = clamp((t - T.start) / 0.3, 0, 1), o = clamp((T.end - t) / 0.3, 0, 1);
    const x = T.x ?? 0.06, y = T.y ?? 0.1, size = T.size ?? 64;
    out.push(`<div class="title" style="left:${x * W}px;top:${y * H}px;font-size:${size}px;opacity:${Math.min(k, o)};transform:translateY(${(1 - k) * 18}px)">${T.text}</div>`);
  }
  box.innerHTML = out.join("");
}

// ---------- grain (deterministic)
const grainCtx = $("grain").getContext("2d");
const grainImg = grainCtx.createImageData(480, 270);
function drawGrain(frame) {
  const r = rng(frame * 7919 + 13);
  const d = grainImg.data;
  for (let i = 0; i < d.length; i += 4) { const v = r() * 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  grainCtx.putImageData(grainImg, 0, 0);
}

// ---------- main
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.style.cssText = "position:absolute;inset:0;width:1920px;height:1080px";
$("stage").insertBefore(renderer.domElement, $("stage").firstChild);
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 2000);

let STORY = null, SHOTS = [];
window.__ready = (async () => {
  STORY = await (await fetch("/story.json")).json();
  try { CAPS = await (await fetch("/captions.json")).json(); } catch { CAPS = []; }
  capCfg = STORY.captions || {};
  window.__fps = STORY.fps || 30;
  STORY.shots.sort((a, b) => a.start - b.start);
  SHOTS = [];
  for (const s of STORY.shots) SHOTS.push(await buildShot(s, STORY));
  await document.fonts.load('800 76px "Baloo 2"', "अआकखगघ abc");
  await document.fonts.ready;
  if (STORY.grain === false) $("grain").style.display = "none";
  if (STORY.vignette === false) $("vignette").style.display = "none";
  return { duration: STORY.duration, fps: window.__fps, shots: SHOTS.length };
})();

window.renderFrame = (t) => {
  const fps = window.__fps;
  let i = SHOTS.findIndex((S) => t >= S.shot.start && t < S.shot.end);
  if (i < 0) i = t < SHOTS[0].shot.start ? 0 : SHOTS.length - 1;
  const S = SHOTS[i], shot = S.shot, lt = t - shot.start;
  cameraAt(shot, lt, camera);
  animateItems(S, lt, camera);

  // transitions: shot.in applies at this shot's start, the next shot's "in" also shapes this shot's end
  let fade = 0, flash = 0, blur = 0;
  const tin = shot.in || {}, next = SHOTS[i + 1]?.shot, tout = next?.in || {};
  const din = tin.dur ?? 0.4, dout = tout.dur ?? 0.4;
  if (tin.type === "fade" && lt < din) fade = Math.max(fade, 1 - lt / din);
  if (tin.type === "flash" && lt < din) flash = Math.max(flash, 1 - lt / din);
  if (tin.type === "whip" && lt < din / 2) blur = Math.max(blur, 1 - lt / (din / 2));
  const left = shot.end - t;
  if (next && tout.type === "fade" && left < dout) fade = Math.max(fade, 1 - left / dout);
  if (next && tout.type === "whip" && left < dout / 2) blur = Math.max(blur, 1 - left / (dout / 2));
  if (i === 0 && STORY.fade_in !== false && t < 0.5) fade = Math.max(fade, 1 - t / 0.5);
  if (STORY.fade_out !== false && STORY.duration - t < 0.8) fade = Math.max(fade, 1 - (STORY.duration - t) / 0.8);
  if (blur > 0) camera.rotateY(((tin.type === "whip" && lt < din / 2) ? 1 : -1) * blur * 0.35);
  renderer.domElement.style.filter = blur > 0 ? `blur(${(blur * 18).toFixed(1)}px)` : "none";
  $("fade").style.opacity = fade.toFixed(3);
  $("flash").style.opacity = flash.toFixed(3);

  renderer.render(S.scene, camera);
  drawTitles(t, STORY.titles);
  drawCaptions(t, shot);
  if (STORY.grain !== false) drawGrain(Math.round(t * fps));
  return i;
};
