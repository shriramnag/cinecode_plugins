// Render SHORT/story.json with the engine into a 1920x1080 30 fps MP4 (H.264 + AAC), or into preview stills.
//
//   node render.mjs SHORT                         -> SHORT/out/final.mp4 (uses SHORT/audio/mix.wav)
//   node render.mjs SHORT --stills 0.5,6.2,14     -> SHORT/out/stills/still_0006.20.jpg ...
//   node render.mjs SHORT --from 10 --to 14 --out SHORT/out/test.mp4   (a short test clip)
//   options: --workers N (default 3)  --quality best (slower x264 preset)  --no-audio
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.resolve(HERE, "..", "engine");
const args = process.argv.slice(2);
const SHORT = path.resolve(args[0] || ".");
const opt = (k, d) => { const i = args.indexOf("--" + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };

function loadPlaywright() {
  const tries = [process.cwd() + "/", SHORT + "/", path.dirname(SHORT) + "/", HERE + "/"];
  try { tries.push(execSync("npm root -g", { encoding: "utf8" }).trim() + "/"); } catch {}
  for (const base of tries) {
    for (const name of ["playwright", "playwright-core"]) {
      try { return createRequire(base)(name); } catch {}
    }
  }
  console.error(JSON.stringify({ ok: false, error: "Playwright not found. Run: npm i playwright && npx playwright install chromium" }));
  process.exit(1);
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2" };
function serve() {
  return new Promise((res) => {
    const srv = http.createServer((req, rsp) => {
      let u = decodeURIComponent(req.url.split("?")[0]);
      let file;
      if (u === "/" || u === "/index.html") file = path.join(ENGINE, "index.html");
      else if (u.startsWith("/engine/")) file = path.join(ENGINE, u.slice(8));
      else file = path.join(SHORT, u);
      const root = u.startsWith("/engine/") || u === "/" ? ENGINE : SHORT;
      if (!path.resolve(file).startsWith(root)) { rsp.writeHead(403); return rsp.end(); }
      fs.readFile(file, (err, buf) => {
        if (err) { rsp.writeHead(404); return rsp.end(); }
        rsp.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" });
        rsp.end(buf);
      });
    });
    srv.listen(0, "127.0.0.1", () => res(srv));
  });
}

async function openPage(browser, port) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  let info;
  try { info = await page.evaluate(() => window.__ready); }
  catch (e) { throw new Error("engine failed to load: " + e.message + " " + errors.join(" | ")); }
  return { page, info, errors };
}

function ffmpeg(argv) {
  const p = spawn("ffmpeg", argv, { stdio: ["pipe", "ignore", "pipe"] });
  let err = "";
  p.stderr.on("data", (d) => { err += d; if (err.length > 20000) err = err.slice(-10000); });
  const done = new Promise((res, rej) => p.on("close", (c) => (c === 0 ? res() : rej(new Error("ffmpeg failed: " + err.slice(-1500))))));
  return { p, done };
}

async function renderRange(browser, port, f0, f1, fps, outFile, preset) {
  const { page, errors } = await openPage(browser, port);
  const ff = ffmpeg(["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", preset, "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(fps), outFile]);
  for (let f = f0; f < f1; f++) {
    await page.evaluate((t) => window.renderFrame(t), f / fps);
    const buf = await page.screenshot({ type: "jpeg", quality: 93 });
    if (!ff.p.stdin.write(buf)) await new Promise((r) => ff.p.stdin.once("drain", r));
    if ((f - f0) % 150 === 0) process.stderr.write(`  frames ${f}/${f1}\n`);
  }
  ff.p.stdin.end();
  await ff.done;
  await page.close();
  return errors;
}

async function main() {
  const { chromium } = loadPlaywright();
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"] });
  const outDir = path.join(SHORT, "out");
  fs.mkdirSync(outDir, { recursive: true });
  try {
    const probe = await openPage(browser, port);
    const { duration, fps } = probe.info;
    if (opt("check-captions")) {
      const caps = JSON.parse(fs.readFileSync(path.join(SHORT, "captions.json"), "utf8"));
      const wide = [];
      for (const c of caps) {
        const w = await probe.page.evaluate((t) => { window.renderFrame(t);
          const el = document.querySelector(".cap .in"); return el ? el.getBoundingClientRect().width : 0; }, (c.start + c.end) / 2 + 0.2);
        if (w > 1920 * 0.86) wide.push({ text: c.text, start: c.start, width_px: Math.round(w) });
      }
      const late = caps.filter((c) => c.end > duration + 0.01).map((c) => c.text);
      console.log(JSON.stringify({ ok: wide.length === 0 && late.length === 0, captions: caps.length, too_wide: wide, after_end: late }));
      return;
    }
    if (opt("stills")) {
      const dir = path.join(outDir, "stills");
      fs.mkdirSync(dir, { recursive: true });
      const times = String(opt("stills")).split(",").map(Number);
      const files = [];
      for (const t of times) {
        await probe.page.evaluate((x) => window.renderFrame(x), t);
        const f = path.join(dir, `still_${t.toFixed(2).padStart(7, "0")}.jpg`);
        await probe.page.screenshot({ path: f, type: "jpeg", quality: 90 });
        files.push(f);
      }
      console.log(JSON.stringify({ ok: true, stills: files, errors: probe.errors }));
      return;
    }
    await probe.page.close();
    const from = Number(opt("from", 0)), to = Math.min(Number(opt("to", duration)), duration);
    const f0 = Math.round(from * fps), f1 = Math.round(to * fps);
    const workers = Math.max(1, Math.min(Number(opt("workers", 3)), os.cpus().length, Math.ceil((f1 - f0) / 60)));
    const preset = opt("quality") === "best" ? "slow" : "veryfast";
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "render-"));
    const per = Math.ceil((f1 - f0) / workers);
    const segs = [];
    const jobs = [];
    const t0 = Date.now();
    for (let w = 0; w < workers; w++) {
      const a = f0 + w * per, b = Math.min(f1, a + per);
      if (a >= b) break;
      const seg = path.join(tmp, `seg_${w}.mp4`);
      segs.push(seg);
      jobs.push(renderRange(browser, port, a, b, fps, seg, preset));
    }
    const errs = (await Promise.all(jobs)).flat();
    fs.writeFileSync(path.join(tmp, "list.txt"), segs.map((s) => `file '${s}'`).join("\n"));
    const out = path.resolve(opt("out", path.join(outDir, "final.mp4")));
    const mix = path.join(SHORT, "audio", "mix.wav");
    const useAudio = !opt("no-audio") && fs.existsSync(mix);
    const a = ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", path.join(tmp, "list.txt")];
    if (useAudio) a.push("-ss", String(from), "-t", String(to - from), "-i", mix);
    a.push("-map", "0:v:0");
    if (useAudio) a.push("-map", "1:a:0", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2");
    a.push("-c:v", "copy", "-movflags", "+faststart", "-shortest", out);
    await ffmpeg(a).done;
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(JSON.stringify({ ok: true, file: out, seconds: +(to - from).toFixed(2), frames: f1 - f0, workers,
      audio: useAudio, render_minutes: +((Date.now() - t0) / 60000).toFixed(1), errors: [...new Set(errs)].slice(0, 10) }));
  } finally {
    await browser.close();
    srv.close();
  }
}
main().catch((e) => { console.error(JSON.stringify({ ok: false, error: String(e.message || e) })); process.exit(1); });
