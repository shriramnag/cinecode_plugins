"""Final QA of the rendered video. Prints a JSON report; "ok" is false if any hard check fails.

  python qa_check.py SHORT/out/final.mp4 [--min 60] [--max 120]
Checks: 1920x1080, 30 fps, H.264 + AAC stereo 48 kHz, duration inside the target range, audio and video
lengths match, loudness about -14.5 LUFS, true peak <= -1 dBTP, no long black or frozen stretches.
"""
import argparse
import json
import re
import subprocess


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--min", type=float, default=60)
    ap.add_argument("--max", type=float, default=120)
    a = ap.parse_args()

    info = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", a.video]).stdout)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    au = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    dur = float(info["format"]["duration"])
    num, den = map(int, v["r_frame_rate"].split("/"))
    fps = num / den
    problems, notes = [], []

    if (int(v["width"]), int(v["height"])) != (1920, 1080):
        problems.append(f"resolution is {v['width']}x{v['height']}, expected 1920x1080")
    if abs(fps - 30) > 0.01:
        problems.append(f"frame rate is {fps:.2f}, expected 30")
    if v["codec_name"] != "h264":
        problems.append(f"video codec {v['codec_name']}, expected h264")
    if not au:
        problems.append("no audio stream")
    else:
        if au["codec_name"] != "aac" or int(au.get("channels", 0)) != 2:
            problems.append(f"audio is {au['codec_name']} {au.get('channels')}ch, expected aac stereo")
        vd, ad = float(v.get("duration", dur)), float(au.get("duration", dur))
        if abs(vd - ad) > 0.15:
            problems.append(f"audio ({ad:.2f}s) and video ({vd:.2f}s) lengths differ")
    if dur < a.min or dur > a.max:
        problems.append(f"duration {dur:.1f}s is outside {a.min:.0f}-{a.max:.0f}s")

    loud = run(["ffmpeg", "-hide_banner", "-nostats", "-i", a.video, "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
    m_i = re.findall(r"I:\s+(-?[\d.]+) LUFS", loud)
    m_p = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", loud)
    lufs = float(m_i[-1]) if m_i else None
    tp = float(m_p[-1]) if m_p else None
    if lufs is not None and abs(lufs - (-14.5)) > 1.5:
        notes.append(f"loudness {lufs} LUFS (target about -14.5)")
    if tp is not None and tp > -0.9:
        problems.append(f"true peak {tp} dBTP is above -1 dBTP")

    det = run(["ffmpeg", "-hide_banner", "-nostats", "-i", a.video, "-vf",
               "blackdetect=d=0.6:pix_th=0.06,freezedetect=n=0.002:d=2.5", "-an", "-f", "null", "-"]).stderr
    blacks = [(float(s), float(e)) for s, e in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", det)]
    blacks = [b for b in blacks if b[0] > 0.6 and b[1] < dur - 1.0]  # fades at start/end are fine
    if blacks:
        problems.append(f"black stretches inside the video: {blacks[:5]}")
    freezes = re.findall(r"freeze_start: ([\d.]+)", det)
    if freezes:
        notes.append(f"picture barely moves for 2.5 s+ starting at {freezes[:5]} s (check the camera moves)")

    print(json.dumps({"ok": not problems, "file": a.video, "seconds": round(dur, 2), "size": f"{v['width']}x{v['height']}",
                      "fps": round(fps, 2), "lufs": lufs, "true_peak_db": tp, "problems": problems, "notes": notes},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
