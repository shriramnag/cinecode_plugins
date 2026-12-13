"""Word timings for the Hindi script + caption groups.

The caption TEXT always comes from the approved script (correct spelling, matras, punctuation).
Only the TIMES come from speech recognition or from the TTS engine.

Usage:
  python align_words.py SHORT/voice/final.wav SHORT/script.txt SHORT
        [--tts-words SHORT/voice/tts_words_final.json]   # AI voice: timings from edge-tts
        [--model large-v3-turbo] [--whisper-json file]   # own voice: faster-whisper (Hindi)
        [--max-words 4] [--max-chars 26]
Writes SHORT/words.json and SHORT/captions.json and prints a short JSON report.
"""
import argparse
import difflib
import json
import pathlib
import re
import subprocess
import unicodedata

PUNCT = "।॥,.?!\"'“”‘’:;…()[]{}-–—|/"
DEV_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


def norm(s):
    s = unicodedata.normalize("NFC", s)
    s = s.translate(DEV_DIGITS).lower()
    s = s.replace("़", "").replace("ँ", "ं").replace("‌", "").replace("‍", "")
    s = unicodedata.normalize("NFD", s)  # split precomposed nukta letters, then drop nukta
    s = s.replace("़", "")
    s = unicodedata.normalize("NFC", s)
    return "".join(ch for ch in s if ch not in PUNCT and not ch.isspace())


def script_words(text):
    text = text.replace("```text", "").replace("```", "")
    return [w for w in re.split(r"\s+", text.strip()) if norm(w)]


def whisper_words(audio, model_name, prompt):
    from faster_whisper import WhisperModel
    try:
        model = WhisperModel(model_name, device="auto", compute_type="auto")
    except Exception:  # noqa: BLE001
        model = WhisperModel(model_name, device="cpu", compute_type="int8")
    segs, _ = model.transcribe(str(audio), language="hi", word_timestamps=True, vad_filter=False,
                               initial_prompt=prompt[:220], beam_size=5)
    out = []
    for sg in segs:
        for w in sg.words or []:
            out.append({"text": w.word.strip(), "start": float(w.start), "end": float(w.end)})
    return out


def char_times(timed):
    """Flatten timed words into a normalized char string with a time per char."""
    chars, times = [], []
    for w in timed:
        n = norm(w["text"])
        if not n:
            continue
        s, e = float(w["start"]), float(w["end"])
        e = max(e, s + 0.02)
        for k, ch in enumerate(n):
            chars.append(ch)
            times.append((s + (e - s) * k / len(n), s + (e - s) * (k + 1) / len(n)))
    return "".join(chars), times


def align(script, timed, total):
    src, src_t = char_times(timed)
    spans, tgt = [], []
    for w in script:
        n = norm(w)
        spans.append((len(tgt), len(tgt) + len(n)))
        tgt.extend(n)
    tgt = "".join(tgt)
    m = [None] * len(tgt)
    sm = difflib.SequenceMatcher(None, tgt, src, autojunk=False)
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            m[blk.a + k] = src_t[blk.b + k]
    res = []
    for w, (a, b) in zip(script, spans):
        got = [m[i] for i in range(a, b) if m[i] is not None]
        if got and len(got) >= max(1, (b - a) // 3):
            res.append({"text": w, "start": got[0][0], "end": got[-1][1], "matched": True})
        else:
            res.append({"text": w, "start": None, "end": None, "matched": False})
    # interpolate unmatched words between their matched neighbours, by character length
    i = 0
    while i < len(res):
        if res[i]["matched"]:
            i += 1
            continue
        j = i
        while j < len(res) and not res[j]["matched"]:
            j += 1
        t0 = res[i - 1]["end"] if i > 0 else 0.0
        t1 = res[j]["start"] if j < len(res) else total
        lens = [max(1, len(norm(res[k]["text"]))) for k in range(i, j)]
        tot = sum(lens)
        acc = t0
        for k, ln in zip(range(i, j), lens):
            d = (t1 - t0) * ln / tot
            res[k]["start"], res[k]["end"] = acc, acc + d
            acc += d
        i = j
    # keep times monotonic
    last = 0.0
    for r in res:
        r["start"] = max(r["start"], last)
        r["end"] = max(r["end"], r["start"] + 0.05)
        last = r["start"]
        r["start"], r["end"] = round(r["start"], 3), round(r["end"], 3)
    return res


def group(words, max_words, max_chars, total):
    caps, cur = [], []

    def flush():
        if cur:
            caps.append({"text": " ".join(w["text"] for w in cur), "start": cur[0]["start"],
                         "end": cur[-1]["end"],
                         "words": [{"text": w["text"], "start": w["start"], "end": w["end"]} for w in cur]})
            cur.clear()

    for i, w in enumerate(words):
        if cur:
            gap = w["start"] - cur[-1]["end"]
            length = len(" ".join(x["text"] for x in cur + [w]))
            full = len(cur) >= max_words or length > max_chars
            # do not leave one word alone at the end of a clause: let it join if it nearly fits
            orphan = w["text"][-1:] in "।॥,.?!:;…" and len(cur) <= max_words and length <= max_chars + 8
            if gap > 0.35 or (full and not orphan):
                flush()
        cur.append(w)
        if w["text"][-1:] in "।॥,.?!:;…":
            flush()
    flush()
    for k, c in enumerate(caps):
        nxt = caps[k + 1]["start"] if k + 1 < len(caps) else total
        c["end"] = round(min(nxt, max(c["end"] + 0.35, c["start"] + 0.45)), 3)
    return caps


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                          "default=nk=1:nw=1", str(path)], capture_output=True, text=True).stdout
    return float(out.strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("script")
    ap.add_argument("short_dir")
    ap.add_argument("--tts-words")
    ap.add_argument("--whisper-json")
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--max-words", type=int, default=4)
    ap.add_argument("--max-chars", type=int, default=26)
    a = ap.parse_args()

    total = duration(a.audio)
    text = pathlib.Path(a.script).read_text(encoding="utf-8")
    sw = script_words(text)
    if a.tts_words:
        timed, source = json.loads(pathlib.Path(a.tts_words).read_text(encoding="utf-8")), "tts"
    elif a.whisper_json:
        timed, source = json.loads(pathlib.Path(a.whisper_json).read_text(encoding="utf-8")), "whisper-json"
    else:
        timed, source = whisper_words(a.audio, a.model, " ".join(sw)), f"faster-whisper {a.model}"

    words = align(sw, timed, total)
    caps = group(words, a.max_words, a.max_chars, total)
    d = pathlib.Path(a.short_dir)
    (d / "words.json").write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding="utf-8")
    (d / "captions.json").write_text(json.dumps(caps, ensure_ascii=False, indent=1), encoding="utf-8")
    matched = sum(w["matched"] for w in words)
    print(json.dumps({"source": source, "audio_seconds": round(total, 2), "script_words": len(sw),
                      "matched_words": matched, "match_ratio": round(matched / max(1, len(sw)), 3),
                      "captions": len(caps)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
