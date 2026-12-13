"""Procedural background music + sound effects, mixed under the voice. No samples, no downloads.

Usage:
  python make_sound.py SHORT/audio/sound.json SHORT/voice/final.wav SHORT/audio
Writes mix.wav (48 kHz stereo), stems/{voice,music,sfx}.wav and sound_report.json.

sound.json:
{ "seed": 7,
  "music": { "sections": [ {"t": 0, "mood": "mystery", "energy": 0.5}, {"t": 48.0, "mood": "tense", "energy": 0.3} ],
             "stop_at": 101.5, "drone": true, "under_voice_db": 10 },
  "sfx": [ {"t": 0.0, "kind": "whoosh"}, {"t": 4.1, "kind": "impact", "gain_db": -2} ],
  "tail": 1.5 }
Moods: curious, playful, tense, wonder, calm, mystery, epic, sad, desi.
"""
import json
import pathlib
import sys

import numpy as np
from scipy.signal import butter, sosfilt

from audio_util import SR, decode, dump, envelope, limit, lufs, true_peak_db, write_wav

MOODS = {
    #           bpm  scale (semitones)          progression (scale degrees, 0-based)
    "curious": (96, [0, 2, 3, 5, 7, 9, 10], [0, 3, 6, 4]),
    "playful": (112, [0, 2, 4, 5, 7, 9, 11], [0, 4, 5, 3]),
    "tense": (84, [0, 1, 3, 5, 7, 8, 10], [0, 1, 0, 5]),
    "wonder": (76, [0, 2, 4, 6, 7, 9, 11], [0, 1, 4, 5]),
    "calm": (70, [0, 2, 4, 5, 7, 9, 11], [0, 5, 3, 4]),
    "mystery": (80, [0, 2, 3, 5, 7, 8, 11], [0, 5, 3, 4]),
    "epic": (90, [0, 2, 3, 5, 7, 8, 10], [0, 5, 2, 6]),
    "sad": (68, [0, 2, 3, 5, 7, 8, 10], [0, 5, 2, 6]),
    "desi": (92, [0, 1, 4, 5, 7, 8, 11], [0, 3, 0, 4]),  # Bhairav-like colour
}


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def adsr(n, a, d, s, r, sr=SR):
    a, d, r = int(a * sr), int(d * sr), int(r * sr)
    env = np.full(n, s, dtype=np.float64)
    a = min(a, n)
    env[:a] = np.linspace(0, 1, a, endpoint=False) if a else env[:a]
    d = min(d, n - a)
    if d > 0:
        env[a:a + d] = np.linspace(1, s, d, endpoint=False)
    r = min(r, n)
    if r > 0:
        env[n - r:] *= np.linspace(1, 0, r)
    return env


def osc(kind, f, n, rng, detune=0.0, phase=None):
    t = np.arange(n) / SR
    ph = rng.random() * 2 * np.pi if phase is None else phase
    w = 2 * np.pi * f * (1 + detune) * t + ph
    if kind == "sine":
        return np.sin(w)
    if kind == "tri":
        return 2 / np.pi * np.arcsin(np.sin(w))
    if kind == "saw":
        return 2 * ((w / (2 * np.pi)) % 1.0) - 1
    raise ValueError(kind)


def lp(x, fc, order=2):
    sos = butter(order, min(fc, SR / 2 - 100) / (SR / 2), btype="low", output="sos")
    return sosfilt(sos, x, axis=0)


def hp(x, fc, order=2):
    sos = butter(order, fc / (SR / 2), btype="high", output="sos")
    return sosfilt(sos, x, axis=0)


def bp(x, lo, hi):
    sos = butter(2, [lo / (SR / 2), min(hi, SR / 2 - 100) / (SR / 2)], btype="band", output="sos")
    return sosfilt(sos, x, axis=0)


def place(buf, sig, t, pan=0.0):
    i = int(t * SR)
    if i >= len(buf) or i + len(sig) <= 0:
        return
    if i < 0:
        sig, i = sig[-i:], 0
    sig = sig[:len(buf) - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[i:i + len(sig), 0] += sig * l * 1.414
    buf[i:i + len(sig), 1] += sig * r * 1.414


# ---------------------------------------------------------------- music
def section_at(sections, t):
    cur = sections[0]
    for s in sections:
        if s["t"] <= t + 1e-6:
            cur = s
    return cur


def make_music(cfg, length, rng):
    sections = sorted(cfg.get("sections") or [{"t": 0, "mood": "curious", "energy": 0.5}], key=lambda s: s["t"])
    stop_at = float(cfg.get("stop_at", length))
    root = 45 + int(rng.integers(0, 7))  # A2..D#3
    buf = np.zeros((int(length * SR) + SR * 4, 2))
    t = 0.0
    bar_i = 0
    while t < stop_at:
        sec = section_at(sections, t)
        bpm, scale, prog = MOODS.get(sec["mood"], MOODS["curious"])
        e = float(np.clip(sec.get("energy", 0.5), 0, 1))
        beat = 60.0 / bpm
        bar = 4 * beat
        deg = prog[bar_i % len(prog)]

        def note(d, octv=0):
            return root + 12 * octv + scale[d % 7] + 12 * (d // 7)

        chord = [note(deg), note(deg + 2), note(deg + 4)]
        n = int(bar * SR)
        # pad: detuned saws, slow attack, dark low-pass that opens with energy
        pad = np.zeros(n)
        for m in chord:
            for dt in (-0.004, 0.0, 0.005):
                pad += osc("saw", hz(m + 12), n, rng, dt)
        pad = lp(pad, 700 + 1800 * e) * adsr(n, 0.35, 0.3, 0.8, 0.35) * 0.045
        place(buf, pad, t, pan=-0.25)
        place(buf, pad * 0.9, t + 0.012, pan=0.25)
        # bass on beats 1 and 3
        for b in (0, 2):
            bn = int(beat * 1.8 * SR)
            bs = (osc("sine", hz(chord[0] - 12), bn, rng) + 0.25 * osc("tri", hz(chord[0]), bn, rng))
            place(buf, bs * adsr(bn, 0.01, 0.25, 0.5, 0.2) * (0.10 + 0.08 * e), t + b * beat)
        # pluck arpeggio when there is some energy
        if e >= 0.35:
            steps = 8
            pattern = [0, 1, 2, 1, 0, 2, 1, 2] if bar_i % 2 == 0 else [0, 2, 1, 2, 0, 1, 2, 1]
            for k in range(steps):
                if e < 0.5 and k % 2:
                    continue
                m = chord[pattern[k]] + 24
                pn = int(beat * 0.6 * SR)
                pl = lp(osc("tri", hz(m), pn, rng) + 0.3 * osc("saw", hz(m), pn, rng), 3500)
                place(buf, pl * adsr(pn, 0.003, 0.18, 0.0, 0.05) * 0.05, t + k * beat / 2,
                      pan=0.4 * np.sin(k))
        # drums with higher energy
        if e >= 0.5:
            for b in range(4):
                if b in (0, 2) or e > 0.75:
                    kn = int(0.35 * SR)
                    tt = np.arange(kn) / SR
                    f = 45 + 90 * np.exp(-tt * 30)
                    kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 9)
                    place(buf, kick * 0.22, t + b * beat)
            for k in range(8):
                hn = int(0.06 * SR)
                hat = hp(rng.standard_normal(hn), 7000) * np.exp(-np.arange(hn) / SR * 60)
                place(buf, hat * (0.03 if k % 2 else 0.045) * e, t + k * beat / 2, pan=0.3)
            if e >= 0.7:
                for b in (1, 3):
                    sn = int(0.25 * SR)
                    sn_sig = bp(rng.standard_normal(sn), 1200, 6000) * np.exp(-np.arange(sn) / SR * 18)
                    place(buf, sn_sig * 0.12, t + b * beat)
        t += bar
        bar_i += 1
    # optional tanpura-like drone (Sa-Pa) under everything
    if cfg.get("drone"):
        dn = int(min(stop_at, length) * SR)
        drone = np.zeros(dn)
        for m, g in ((root, 1.0), (root + 7, 0.6), (root + 12, 0.5)):
            for h in range(1, 9):
                drone += g / h ** 1.2 * osc("sine", hz(m) * h * (1 + 0.0008 * h), dn, rng)
        drone *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.23 * np.arange(dn) / SR) ** 2
        place(buf, drone * 0.012, 0.0)
    # fade-out over the last bar before stop_at
    stop_i = int(stop_at * SR)
    fo = int(1.2 * SR)
    a = max(0, stop_i - fo)
    buf[a:stop_i] *= np.linspace(1, 0, stop_i - a)[:, None]
    buf[stop_i:] = 0
    fi = int(0.4 * SR)
    buf[:fi] *= np.linspace(0, 1, fi)[:, None]
    return buf[:int(length * SR)]


# ---------------------------------------------------------------- sound effects
def sfx(kind, rng, p):
    def noise(sec):
        return rng.standard_normal(int(sec * SR))

    def tt(sec):
        return np.arange(int(sec * SR)) / SR

    pitch = float(p.get("pitch", 1.0))
    dur = float(p.get("dur", 0))
    if kind in ("whoosh", "swish"):
        d = 0.6 if kind == "whoosh" else 0.3
        x = noise(d)
        t = tt(d)
        up = p.get("up", True)
        centre = (600 + 3000 * (t / d)) if up else (3600 - 3000 * (t / d))
        out = np.zeros_like(x)
        for i in range(0, len(x), 512):  # moving band-pass
            c = centre[i]
            seg = bp(x[max(0, i - 2048):i + 512], c * 0.6, c * 1.6)
            out[i:i + 512] = seg[-len(out[i:i + 512]):]
        return out * np.sin(np.pi * t / d) ** 2 * 0.5
    if kind == "pop":
        t = tt(0.12)
        f = 900 * pitch * np.exp(-t * 25) + 300
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 40)
    if kind == "boing":
        t = tt(0.5)
        f = 220 * pitch * (1 + 0.5 * np.sin(2 * np.pi * 12 * t) * np.exp(-t * 6))
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5) * 0.8
    if kind in ("thud", "impact", "dhamak"):
        d = 0.9 if kind != "thud" else 0.4
        t = tt(d)
        f = 40 + 120 * np.exp(-t * 20)
        body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (5 if kind != "thud" else 12))
        crack = lp(noise(d), 2500) * np.exp(-t * 30) * (0.6 if kind != "thud" else 0.2)
        return body + crack
    if kind == "crash":
        t = tt(1.6)
        hit = sfx("impact", rng, {})
        body = np.zeros(len(t))
        body[:len(hit)] = hit[:len(t)]
        return hp(noise(1.6), 2500) * np.exp(-t * 2.5) * 0.6 + body * 0.5
    if kind in ("click", "tick"):
        t = tt(0.03)
        return bp(noise(0.03), 2000 * pitch, 8000) * np.exp(-t * 300) * (1.2 if kind == "click" else 0.8)
    if kind in ("ding", "chime", "ghanti"):
        d = 1.6 if kind != "ding" else 1.0
        t = tt(d)
        base = hz(float(p.get("note", 84))) * pitch
        ratios = (1, 2.76, 5.4) if kind == "ghanti" else (1, 2.0, 3.01)
        x = sum(np.sin(2 * np.pi * base * r * t) * np.exp(-t * (2.5 + k * 2)) / (k + 1)
                for k, r in enumerate(ratios))
        return x * 0.6
    if kind == "sparkle":
        out = np.zeros(int(0.9 * SR))
        for k in range(7):
            m = 88 + rng.integers(0, 12)
            s = sfx("ding", rng, {"note": m})[:int(0.4 * SR)] * 0.3
            i = int(k * 0.07 * SR)
            out[i:i + len(s)] += s[:len(out) - i]
        return out
    if kind == "splash":
        t = tt(0.8)
        return bp(noise(0.8), 400, 5000) * (np.exp(-t * 6) * (1 - np.exp(-t * 200))) * 0.8
    if kind == "step":
        soft = p.get("surface", "stone") == "soft"
        t = tt(0.15)
        return lp(noise(0.15), 900 if soft else 3000) * np.exp(-t * 40) * 0.6
    if kind == "creak":
        t = tt(0.9)
        f = 120 + 60 * np.sin(2 * np.pi * 1.3 * t)
        x = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * (rng.random(len(t)) > 0.3)
        return bp(x, 300, 2500) * np.sin(np.pi * t / 0.9) * 0.3
    if kind in ("rumble", "wind"):
        d = dur or 2.0
        t = tt(d)
        x = lp(noise(d), 160) * 3 if kind == "rumble" else bp(noise(d), 300, 1400)
        return x * np.sin(np.pi * t / d) * 0.6
    if kind == "zap":
        t = tt(0.35)
        f = 2000 * np.exp(-t * 10) + 200
        return np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 8) * 0.3
    if kind in ("slide_up", "slide_down", "riser"):
        d = dur or (0.5 if kind != "riser" else 2.0)
        t = tt(d)
        f0, f1 = (200, 1200) if kind != "slide_down" else (1200, 200)
        f = f0 * (f1 / f0) ** (t / d)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR)
        if kind == "riser":
            x = 0.5 * x + bp(noise(d), 500, 6000) * 0.6
            return x * (t / d) ** 2
        return x * np.sin(np.pi * t / d) * 0.5
    if kind == "drum":
        part = p.get("drum", "kick")
        if part == "kick":
            t = tt(0.4)
            f = 45 + 90 * np.exp(-t * 30)
            return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
        if part == "snare":
            t = tt(0.3)
            return bp(noise(0.3), 1000, 7000) * np.exp(-t * 15) * 0.7
        t = tt(0.08)
        return hp(noise(0.08), 7000) * np.exp(-t * 60) * 0.5
    if kind == "dhol":
        t = tt(0.5)
        f = 70 + 60 * np.exp(-t * 25)
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
                + bp(noise(0.5), 1500, 5000) * np.exp(-t * 35) * 0.4)
    if kind in ("gulp", "bubble"):
        t = tt(0.18)
        f = (300 + 900 * t / 0.18) * pitch
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / 0.18) * 0.6
    if kind == "buzz":
        d = dur or 0.6
        t = tt(d)
        return lp(osc("saw", 110 * pitch, len(t), rng), 1800) * np.sin(np.pi * t / d) * 0.4
    if kind == "clang":
        t = tt(1.2)
        x = sum(np.sin(2 * np.pi * f * pitch * t) * np.exp(-t * (3 + k)) for k, f in
                enumerate((523, 1187, 1690, 2390)))
        return x * 0.3
    raise ValueError(f"unknown sfx kind: {kind}")


# ---------------------------------------------------------------- mix
def main():
    cfg_path, voice_path, out_dir = sys.argv[1:4]
    cfg = json.loads(pathlib.Path(cfg_path).read_text(encoding="utf-8"))
    out = pathlib.Path(out_dir)
    (out / "stems").mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(int(cfg.get("seed", 1)))

    voice = decode(voice_path, SR, 2).astype(np.float64)
    tail = float(cfg.get("tail", 1.0))
    n = len(voice) + int(tail * SR)
    length = n / SR
    v = np.zeros((n, 2))
    v[:len(voice)] = voice
    # voice: plain gain only, to about -16 LUFS
    v_l = lufs(v)
    v *= 10 ** ((-16.0 - v_l) / 20)

    mcfg = cfg.get("music", {})
    music = make_music(mcfg, length, rng) if mcfg.get("sections") is not None or mcfg else np.zeros((n, 2))
    music = music[:n] if len(music) >= n else np.pad(music, ((0, n - len(music)), (0, 0)))
    under = float(mcfg.get("under_voice_db", 10))
    m_l = lufs(music)
    if m_l > -69:
        music *= 10 ** ((-16.0 - under - m_l) / 20)
    # side-chain ducking: music dips while the voice speaks
    venv = envelope(v, SR, 60)
    speaking = venv > (np.max(venv) * 0.06)
    duck = np.where(speaking, 10 ** (-4 / 20), 1.0)
    k = int(0.15 * SR)
    duck = np.convolve(duck, np.ones(k) / k, mode="same")
    music *= duck[:, None]

    fx = np.zeros((n, 2))
    for ev in cfg.get("sfx", []):
        s = sfx(ev["kind"], rng, ev)
        s = s / (np.max(np.abs(s)) + 1e-9)
        s *= 10 ** (float(ev.get("gain_db", 0)) / 20)
        place(fx, s, float(ev["t"]), pan=float(ev.get("pan", 0)))
    v_peak = np.max(np.abs(v)) + 1e-9
    fx_peak = np.max(np.abs(fx))
    if fx_peak > 0:
        fx *= min(1.0, 0.6 * v_peak / fx_peak)

    mix = v + music + fx
    m_l = lufs(mix)
    mix *= 10 ** ((-14.5 - m_l) / 20)
    g = 10 ** ((-14.5 - m_l) / 20)
    mix = limit(mix, -1.2)

    write_wav(out / "mix.wav", mix)
    write_wav(out / "stems" / "voice.wav", v * g)
    write_wav(out / "stems" / "music.wav", music * g)
    write_wav(out / "stems" / "sfx.wav", fx * g)
    rep = {
        "seconds": round(length, 2),
        "mix_lufs": round(lufs(mix), 2),
        "mix_true_peak_db": round(true_peak_db(mix), 2),
        "voice_lufs": round(lufs(v * g), 2),
        "music_lufs": round(lufs(music * g), 2) if np.any(music) else None,
        "sfx_count": len(cfg.get("sfx", [])),
    }
    if rep["music_lufs"] is not None:
        rep["music_under_voice_db"] = round(rep["voice_lufs"] - rep["music_lufs"], 2)
    dump(out / "sound_report.json", rep)
    print(json.dumps(rep))


if __name__ == "__main__":
    main()
