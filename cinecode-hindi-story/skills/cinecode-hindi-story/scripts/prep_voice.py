"""Prepare the voiceover: decode to 48 kHz, trim the start/end silence and shorten only very long pauses.
The voice itself is never EQ'd, denoised, compressed or pitch-shifted here.

Usage:
  python prep_voice.py INPUT_AUDIO SHORT/voice/final.wav [--max-gap 1.0] [--keep-gap 0.5]
                       [--words SHORT/voice/tts_words.json --words-out SHORT/voice/tts_words_final.json]
Prints a JSON report: duration before/after, cuts made.
"""
import argparse
import json

import numpy as np

from audio_util import SR, decode, write_wav


def find_silences(mono, sr, min_len):
    hop = int(0.02 * sr)
    n = len(mono) // hop
    if n == 0:
        return [], -60
    fr = mono[:n * hop].reshape(n, hop)
    db = 20 * np.log10(np.sqrt(np.mean(fr ** 2, axis=1)) + 1e-9)
    thr = float(np.clip(np.percentile(db, 15) + 10, -55, -35))
    quiet = db < thr
    out, i = [], 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if (j - i) * hop / sr >= min_len:
                out.append((i * hop / sr, j * hop / sr))
            i = j
        else:
            i += 1
    return out, thr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inp")
    ap.add_argument("out")
    ap.add_argument("--max-gap", type=float, default=1.0, help="pauses longer than this are shortened")
    ap.add_argument("--keep-gap", type=float, default=0.5, help="length a long pause is shortened to")
    ap.add_argument("--edge", type=float, default=0.15, help="silence kept at the very start and end")
    ap.add_argument("--words")
    ap.add_argument("--words-out")
    a = ap.parse_args()

    x = decode(a.inp, SR, 2)
    mono = x.mean(axis=1)
    dur0 = len(x) / SR
    sil, thr = find_silences(mono, SR, 0.08)

    # segments of the ORIGINAL timeline to keep
    keep = []
    start = 0.0
    if sil and sil[0][0] <= 0.001:
        start = max(0.0, sil[0][1] - a.edge)
    end = dur0
    if sil and sil[-1][1] >= dur0 - 0.03:
        end = min(dur0, sil[-1][0] + a.edge)
    cur = start
    cuts = []
    for s, e in sil:
        if s <= start + 1e-6 or e >= end - 1e-6:
            continue
        if e - s > a.max_gap:
            half = a.keep_gap / 2
            keep.append((cur, s + half))
            cuts.append({"from": round(s + half, 3), "to": round(e - half, 3)})
            cur = e - half
    keep.append((cur, end))

    fade = int(0.01 * SR)
    pieces = []
    for s, e in keep:
        seg = x[int(s * SR):int(e * SR)].copy()
        if len(seg) > 2 * fade:
            ramp = np.linspace(0, 1, fade)[:, None]
            seg[:fade] *= ramp
            seg[-fade:] *= ramp[::-1]
        pieces.append(seg)
    y = np.concatenate(pieces) if pieces else x
    write_wav(a.out, y, SR)

    def remap(t):
        out_t, acc = None, 0.0
        for s, e in keep:
            if t < s:
                return acc
            if t <= e:
                return acc + (t - s)
            acc += e - s
        return acc if out_t is None else out_t

    if a.words and a.words_out:
        with open(a.words, encoding="utf-8") as f:
            w = json.load(f)
        for it in w:
            it["start"] = round(remap(it["start"]), 3)
            it["end"] = round(remap(it["end"]), 3)
        with open(a.words_out, "w", encoding="utf-8") as f:
            json.dump(w, f, ensure_ascii=False, indent=1)

    print(json.dumps({"input_seconds": round(dur0, 2), "output_seconds": round(len(y) / SR, 2),
                      "silence_threshold_db": round(thr, 1), "long_pauses_shortened": len(cuts),
                      "cuts": cuts}, ensure_ascii=False))


if __name__ == "__main__":
    main()
