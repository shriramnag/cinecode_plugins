"""Make a Hindi voiceover from the approved script (used only when the user chooses the AI voice).

Usage:
  python make_voice.py SHORT/script.txt SHORT/voice --voice male|female [--rate +0%] [--pitch +0Hz]

Tries, in order:
  1. edge-tts (Microsoft neural Hindi voices, free, needs internet to speech.platform.bing.com).
     Writes voice/raw.mp3 and voice/tts_words.json (word timings straight from the TTS).
  2. gTTS (Google Translate voice, needs internet to translate.google.com). No word timings,
     so run align_words.py afterwards.
Prints one JSON line: {"ok": true/false, "engine": ..., "file": ..., "words": path-or-null, "error": ...}
"""
import argparse
import asyncio
import json
import pathlib
import sys

VOICES = {
    "male": "hi-IN-MadhurNeural",
    "female": "hi-IN-SwaraNeural",
}


async def _edge(text, voice, rate, pitch, out_mp3):
    import edge_tts
    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    words = []
    with open(out_mp3, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                s = chunk["offset"] / 1e7
                words.append({"text": chunk["text"], "start": round(s, 3),
                              "end": round(s + chunk["duration"] / 1e7, 3)})
    return words


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("outdir")
    ap.add_argument("--voice", default="male", help="male, female, or a full edge-tts voice name")
    ap.add_argument("--rate", default="+0%")
    ap.add_argument("--pitch", default="+0Hz")
    a = ap.parse_args()

    text = pathlib.Path(a.script).read_text(encoding="utf-8").strip()
    text = text.replace("```text", "").replace("```", "").strip()
    out = pathlib.Path(a.outdir)
    out.mkdir(parents=True, exist_ok=True)
    errors = []

    voice = VOICES.get(a.voice, a.voice)
    try:
        words = asyncio.run(_edge(text, voice, a.rate, a.pitch, out / "raw.mp3"))
        if (out / "raw.mp3").stat().st_size < 2000:
            raise RuntimeError("edge-tts returned no audio")
        wpath = None
        if words:
            wpath = out / "tts_words.json"
            wpath.write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding="utf-8")
        print(json.dumps({"ok": True, "engine": f"edge-tts {voice}", "file": str(out / "raw.mp3"),
                          "words": str(wpath) if wpath else None}, ensure_ascii=False))
        return
    except Exception as e:  # noqa: BLE001
        errors.append(f"edge-tts: {type(e).__name__}: {str(e)[:160]}")

    try:
        from gtts import gTTS
        gTTS(text, lang="hi").save(str(out / "raw.mp3"))
        print(json.dumps({"ok": True, "engine": "gTTS hi", "file": str(out / "raw.mp3"), "words": None,
                          "note": "gTTS has one voice only; run align_words.py for timings"},
                         ensure_ascii=False))
        return
    except Exception as e:  # noqa: BLE001
        errors.append(f"gTTS: {type(e).__name__}: {str(e)[:160]}")

    print(json.dumps({"ok": False, "engine": None, "file": None, "words": None,
                      "error": " | ".join(errors)}, ensure_ascii=False))
    sys.exit(1)


if __name__ == "__main__":
    main()
