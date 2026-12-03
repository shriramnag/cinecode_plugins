"""Automated AI video editor backend for `rea-video edit`.

Supports:
- Both YouTube Shorts Vertical 9:16 (1080x1920) AND Long-Form YouTube Landscape 16:9 (1920x1080),
  plus 1:1 square (1080x1080) and original source aspect ratios.
- Strictly clean visual frames by default (`clean_frames=True`, `burn_subtitles=False`).
- Reverse-engineered or manually added multi-scene timelines (`edit_plan.json`).
- Automatic silence trimming (`silencedetect`), `blur_pad` / `crop` aspect adaptation, per-scene
  voiceover duration syncing, background music audio ducking (`sidechaincompress`), and -14 LUFS loudness.
- Fast draft preview renders + cached per-scene rendering so editing one scene only re-encodes that scene.
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any

DEFAULT_CLONED_VOICE_SAMPLE = "/data/user/0/ai.antigem/files/home/projects/user_voice/shriram_cloned_voice_sample.mp3"

FORMAT_SPECS: dict[str, dict[str, Any]] = {
    "9:16": {"width": 1080, "height": 1920, "draft_width": 480, "draft_height": 854, "label": "YouTube Shorts Vertical 9:16"},
    "shorts": {"width": 1080, "height": 1920, "draft_width": 480, "draft_height": 854, "label": "YouTube Shorts Vertical 9:16"},
    "vertical": {"width": 1080, "height": 1920, "draft_width": 480, "draft_height": 854, "label": "YouTube Shorts Vertical 9:16"},
    "16:9": {"width": 1920, "height": 1080, "draft_width": 854, "draft_height": 480, "label": "Long Video Landscape 16:9"},
    "long": {"width": 1920, "height": 1080, "draft_width": 854, "draft_height": 480, "label": "Long Video Landscape 16:9"},
    "landscape": {"width": 1920, "height": 1080, "draft_width": 854, "draft_height": 480, "label": "Long Video Landscape 16:9"},
    "youtube": {"width": 1920, "height": 1080, "draft_width": 854, "draft_height": 480, "label": "Long Video Landscape 16:9"},
    "1:1": {"width": 1080, "height": 1080, "draft_width": 540, "draft_height": 540, "label": "Square 1:1"},
    "square": {"width": 1080, "height": 1080, "draft_width": 540, "draft_height": 540, "label": "Square 1:1"},
}

SILENCE_START_RE = re.compile(r"silence_start:\s*([0-9]+(?:\.[0-9]+)?)")
SILENCE_END_RE = re.compile(r"silence_end:\s*([0-9]+(?:\.[0-9]+)?)")


def normalize_format(fmt: str | None) -> str:
    key = (fmt or "9:16").strip().lower()
    if key in ("9:16", "shorts", "vertical"):
        return "9:16"
    if key in ("16:9", "long", "landscape", "youtube"):
        return "16:9"
    if key in ("1:1", "square"):
        return "1:1"
    if key == "original":
        return "original"
    return "9:16"


def target_dimensions(fmt: str, draft: bool = False, src_width: int = 1080, src_height: int = 1920) -> tuple[int, int]:
    norm = normalize_format(fmt)
    if norm == "original":
        w = max(2, src_width - (src_width % 2))
        h = max(2, src_height - (src_height % 2))
        if draft and w > 854:
            scale = 854.0 / w
            w = max(2, int(w * scale) // 2 * 2)
            h = max(2, int(h * scale) // 2 * 2)
        return w, h
    spec = FORMAT_SPECS.get(norm, FORMAT_SPECS["9:16"])
    return (spec["draft_width"], spec["draft_height"]) if draft else (spec["width"], spec["height"])


def probe_media(path: str | Path) -> dict[str, Any]:
    """Probes video/audio dimensions, duration, fps, and codec via `ffprobe`."""
    p = str(path)
    cmd = ["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", p]
    out = subprocess.run(cmd, check=True, capture_output=True, text=True, encoding="utf-8").stdout
    raw = json.loads(out or "{}")
    v_stream = next((s for s in raw.get("streams") or [] if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in raw.get("streams") or [] if s.get("codec_type") == "audio"), None)
    fmt = raw.get("format") or {}

    dur = 0.0
    for cand in (fmt.get("duration"), (v_stream or {}).get("duration"), (a_stream or {}).get("duration")):
        try:
            d = float(cand)
            if d > 0:
                dur = d
                break
        except (TypeError, ValueError):
            pass

    fps = 30.0
    if v_stream:
        rate = v_stream.get("avg_frame_rate") or v_stream.get("r_frame_rate") or "30/1"
        if "/" in rate:
            a, b = rate.split("/", 1)
            try:
                if float(b) > 0:
                    fps = round(float(a) / float(b), 3)
            except ValueError:
                pass

    return {
        "path": str(Path(p).resolve()),
        "duration_s": round(dur, 3),
        "width": int((v_stream or {}).get("width") or 0),
        "height": int((v_stream or {}).get("height") or 0),
        "fps": fps,
        "video_codec": (v_stream or {}).get("codec_name", ""),
        "has_audio": a_stream is not None,
        "audio_codec": (a_stream or {}).get("codec_name", ""),
        "size_bytes": int(fmt.get("size") or 0),
    }


def detect_silences(path: str | Path, noise_db: str = "-32dB", min_duration: float = 0.65) -> list[tuple[float, float]]:
    """Detects quiet intervals `(start_s, end_s)` via ffmpeg `silencedetect`."""
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats", "-i", str(path),
        "-af", f"silencedetect=noise={noise_db}:d={min_duration}",
        "-f", "null", "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    stderr = proc.stderr or ""
    starts: list[float] = []
    intervals: list[tuple[float, float]] = []
    for line in stderr.splitlines():
        m_start = SILENCE_START_RE.search(line)
        if m_start:
            starts.append(float(m_start.group(1)))
        m_end = SILENCE_END_RE.search(line)
        if m_end and starts:
            s = starts.pop(0)
            e = float(m_end.group(1))
            if e > s:
                intervals.append((round(s, 3), round(e, 3)))
    return intervals


def compute_speech_segments(
    total_duration: float,
    silences: list[tuple[float, float]],
    pad_s: float = 0.12,
    min_segment_s: float = 0.35,
) -> list[tuple[float, float]]:
    """Inverts silence intervals into active non-silent segments to keep."""
    if total_duration <= 0:
        return []
    if not silences:
        return [(0.0, round(total_duration, 3))]

    sorted_silences = sorted(silences)
    keep: list[tuple[float, float]] = []
    cursor = 0.0
    for s_start, s_end in sorted_silences:
        seg_end = min(total_duration, s_start + pad_s)
        if seg_end - cursor >= min_segment_s:
            keep.append((round(cursor, 3), round(seg_end, 3)))
        cursor = max(cursor, s_end - pad_s)
    if total_duration - cursor >= min_segment_s:
        keep.append((round(cursor, 3), round(total_duration, 3)))
    return keep or [(0.0, round(total_duration, 3))]


def build_video_filter_chain(
    scene: dict[str, Any],
    width: int,
    height: int,
    fps: int = 30,
    effective_speed: float = 1.0,
    pad_tail_s: float = 0.0,
) -> str:
    """Builds a clean FFmpeg `-filter_complex` / `-vf` video filter string (never burning subtitles)."""
    parts: list[str] = []

    if abs(effective_speed - 1.0) > 0.01:
        pts_factor = 1.0 / max(0.25, min(4.0, effective_speed))
        parts.append(f"setpts={pts_factor:.4f}*PTS")

    if pad_tail_s > 0.02:
        parts.append(f"tpad=stop_mode=clone:stop_duration={pad_tail_s:.3f}")

    # Optional subtle visual enhancements
    color = scene.get("color_grade") or {}
    contrast = float(color.get("contrast", 1.0))
    saturation = float(color.get("saturation", 1.0))
    brightness = float(color.get("brightness", 0.0))
    if abs(contrast - 1.0) > 0.01 or abs(saturation - 1.0) > 0.01 or abs(brightness) > 0.005:
        parts.append(f"eq=contrast={contrast:.2f}:saturation={saturation:.2f}:brightness={brightness:.2f}")

    crop_mode = (scene.get("crop_mode") or "crop").strip().lower()
    if crop_mode == "blur_pad":
        prefix = ",".join(parts) + "," if parts else ""
        return (
            f"{prefix}split=2[_bg][_fg];"
            f"[_bg]scale={width}:{height}:force_original_aspect_ratio=increase,"
            f"crop={width}:{height},boxblur=20:5[_b];"
            f"[_fg]scale={width}:{height}:force_original_aspect_ratio=decrease[_f];"
            f"[_b][_f]overlay=(W-w)/2:(H-h)/2,fps={fps},format=yuv420p"
        )

    zoom = float(scene.get("zoom", 1.0))
    if zoom > 1.01:
        z_w = int(width * zoom) // 2 * 2
        z_h = int(height * zoom) // 2 * 2
        parts.append(f"scale={z_w}:{z_h}:force_original_aspect_ratio=increase")
        parts.append(f"crop={width}:{height}")
    else:
        parts.append(f"scale={width}:{height}:force_original_aspect_ratio=increase")
        parts.append(f"crop={width}:{height}")

    parts.append(f"fps={fps}")
    parts.append("format=yuv420p")
    return ",".join(parts)


def build_atempo_chain(speed: float) -> str:
    """Decomposes arbitrary playback speed into chained FFmpeg `atempo` stages (0.5..2.0 each)."""
    s = max(0.25, min(4.0, float(speed)))
    if abs(s - 1.0) <= 0.01:
        return ""
    filters: list[str] = []
    while s > 2.0:
        filters.append("atempo=2.0")
        s /= 2.0
    while s < 0.5:
        filters.append("atempo=0.5")
        s /= 0.5
    filters.append(f"atempo={s:.4f}")
    return ",".join(filters)


def create_edit_plan(
    sources: list[str],
    fmt: str = "9:16",
    title: str = "CineCode Video Edit",
    goal: str = "",
    auto_trim_silence: bool = False,
    crop_mode: str | None = None,
    bgm_path: str | None = None,
    voice_profile_path: str = DEFAULT_CLONED_VOICE_SAMPLE,
    output_dir: str | Path | None = None,
    probe_inputs: bool = True,
) -> dict[str, Any]:
    """Builds a structured multi-scene `edit_plan.json` for 9:16 Shorts or 16:9 Long Videos."""
    norm_fmt = normalize_format(fmt)
    out_w, out_h = target_dimensions(norm_fmt, draft=False)
    scenes: list[dict[str, Any]] = []

    idx = 1
    for raw_src in sources:
        src_path = str(Path(raw_src).expanduser())
        meta = probe_media(src_path) if probe_inputs else {
            "duration_s": 5.0, "width": 1080, "height": 1920, "has_audio": True, "fps": 30.0
        }
        src_w = int(meta.get("width") or 0)
        src_h = int(meta.get("height") or 0)
        dur = float(meta.get("duration_s") or 5.0)
        src_is_vertical = src_h > src_w > 0
        target_is_vertical = out_h > out_w
        # Smart default: use blur_pad automatically when cross-orienting (e.g. 9:16 -> 16:9 or vice versa) unless caller specified
        chosen_crop = crop_mode or ("blur_pad" if (src_w > 0 and src_is_vertical != target_is_vertical) else "crop")

        if auto_trim_silence and meta.get("has_audio") and probe_inputs:
            silences = detect_silences(src_path)
            ranges = compute_speech_segments(dur, silences)
        else:
            ranges = [(0.0, round(dur, 3))]

        for start_s, end_s in ranges:
            scenes.append({
                "id": f"scene_{idx:03d}",
                "source": src_path,
                "trim_start": start_s,
                "trim_end": end_s,
                "source_duration_s": round(max(0.1, end_s - start_s), 3),
                "has_source_audio": bool(meta.get("has_audio", True)),
                "crop_mode": chosen_crop,
                "speed": 1.0,
                "zoom": 1.0,
                "mute_original": False,
                "volume": 1.0,
                "voiceover": "",
                "sync_to_voiceover": True,
                "transition": "cut",
                "transition_duration_s": 0.35,
                "color_grade": {"contrast": 1.0, "saturation": 1.0, "brightness": 0.0},
            })
            idx += 1

    out_base = Path(output_dir) if output_dir else (Path(sources[0]).parent if sources else Path("."))
    plan: dict[str, Any] = {
        "schema_version": 1,
        "title": title,
        "goal": goal,
        "format": norm_fmt,
        "width": out_w,
        "height": out_h,
        "fps": 30,
        "clean_frames": True,
        "burn_subtitles": False,
        "voiceover_profile": "Shriram original voice (KikiVoice.ai)",
        "voiceover_sample_path": voice_profile_path,
        "audio_ducking": True,
        "loudness_lufs": -14,
        "bgm": bgm_path or "",
        "bgm_volume": 0.18,
        "output_dir": str(out_base),
        "scenes": scenes,
    }
    return plan


def mutate_plan(plan: dict[str, Any], updates: dict[str, Any]) -> dict[str, Any]:
    """Applies scene-level or global edits (trim, speed, format 9:16/16:9, delete, reorder, voiceover)."""
    if updates.get("format"):
        fmt = normalize_format(updates["format"])
        w, h = target_dimensions(fmt, draft=False)
        plan["format"] = fmt
        plan["width"] = w
        plan["height"] = h
        if updates.get("crop_mode") is None:
            for sc in plan.get("scenes", []):
                sc["crop_mode"] = updates.get("default_crop_mode", sc.get("crop_mode", "crop"))

    if "bgm" in updates and updates["bgm"] is not None:
        plan["bgm"] = updates["bgm"]
    if "bgm_volume" in updates and updates["bgm_volume"] is not None:
        plan["bgm_volume"] = float(updates["bgm_volume"])
    if "audio_ducking" in updates and updates["audio_ducking"] is not None:
        plan["audio_ducking"] = bool(updates["audio_ducking"])
    # Clean frame rule: keep subtitles off unless caller explicitly requests overriding it
    if "burn_subtitles" in updates and updates["burn_subtitles"] is not None:
        plan["burn_subtitles"] = bool(updates["burn_subtitles"])
        plan["clean_frames"] = not plan["burn_subtitles"]

    scenes: list[dict[str, Any]] = plan.setdefault("scenes", [])
    action = (updates.get("action") or "update_scene").lower()

    if action == "delete_scene":
        idx = int(updates.get("scene_index", 0))
        if 1 <= idx <= len(scenes):
            scenes.pop(idx - 1)
    elif action == "reorder_scenes":
        order = updates.get("order") or []
        if len(order) == len(scenes):
            scenes[:] = [scenes[i - 1] for i in order]
    elif action == "append_scene" and updates.get("source"):
        new_sc = create_edit_plan([updates["source"]], fmt=plan.get("format", "9:16"), probe_inputs=False)["scenes"][0]
        new_sc["id"] = f"scene_{len(scenes) + 1:03d}"
        scenes.append(new_sc)
    elif action == "update_scene":
        idx = int(updates.get("scene_index", 1))
        if 1 <= idx <= len(scenes):
            sc = scenes[idx - 1]
            for field in ("trim_start", "trim_end", "speed", "zoom", "volume", "crop_mode", "mute_original",
                          "voiceover", "sync_to_voiceover", "transition", "transition_duration_s", "color_grade"):
                if field in updates and updates[field] is not None:
                    sc[field] = updates[field]

    for i, sc in enumerate(scenes, start=1):
        sc["id"] = f"scene_{i:03d}"
    return plan


def scene_cache_key(scene: dict[str, Any], width: int, height: int, fps: int) -> str:
    payload = {
        "source": scene.get("source", ""),
        "trim_start": scene.get("trim_start", 0.0),
        "trim_end": scene.get("trim_end", 0.0),
        "speed": scene.get("speed", 1.0),
        "zoom": scene.get("zoom", 1.0),
        "crop_mode": scene.get("crop_mode", "crop"),
        "mute_original": scene.get("mute_original", False),
        "volume": scene.get("volume", 1.0),
        "voiceover": scene.get("voiceover", ""),
        "sync_to_voiceover": scene.get("sync_to_voiceover", True),
        "color_grade": scene.get("color_grade", {}),
        "width": width,
        "height": height,
        "fps": fps,
    }
    src = Path(str(scene.get("source", "")))
    if src.exists():
        payload["src_mtime"] = src.stat().st_mtime_ns
    vo = str(scene.get("voiceover", ""))
    if vo and Path(vo).exists():
        payload["vo_mtime"] = Path(vo).stat().st_mtime_ns
    raw = json.dumps(payload, sort_keys=True)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def render_plan(
    plan: dict[str, Any],
    output_path: str | Path,
    draft: bool = False,
    use_cache: bool = True,
) -> dict[str, Any]:
    """Renders an `edit_plan.json` through FFmpeg with scene caching, voice sync, and audio ducking."""
    scenes: list[dict[str, Any]] = plan.get("scenes") or []
    if not scenes:
        raise ValueError("Edit plan has no scenes to render.")

    fmt = normalize_format(plan.get("format", "9:16"))
    w, h = target_dimensions(
        fmt,
        draft=draft,
        src_width=int(plan.get("width") or 1080),
        src_height=int(plan.get("height") or 1920),
    )
    fps = 24 if draft else int(plan.get("fps") or 30)
    crf = "28" if draft else "19"
    preset = "ultrafast" if draft else "medium"

    out_file = Path(output_path).expanduser().resolve()
    out_file.parent.mkdir(parents=True, exist_ok=True)
    cache_dir = out_file.parent / ".rea_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)

    rendered_segments: list[Path] = []
    cache_hits = 0

    for sc in scenes:
        key = scene_cache_key(sc, w, h, fps)
        seg_out = cache_dir / f"seg_{key}.mp4"
        if use_cache and seg_out.exists() and seg_out.stat().st_size > 0:
            cache_hits += 1
            rendered_segments.append(seg_out)
            continue

        src = str(sc["source"])
        trim_start = float(sc.get("trim_start") or 0.0)
        trim_end = float(sc.get("trim_end") or 0.0)
        clip_dur = max(0.1, (trim_end - trim_start) if trim_end > trim_start else probe_media(src)["duration_s"])
        speed = float(sc.get("speed") or 1.0)
        pad_tail = 0.0

        vo_path = str(sc.get("voiceover") or "").strip()
        if vo_path and Path(vo_path).exists() and sc.get("sync_to_voiceover", True):
            vo_dur = probe_media(vo_path)["duration_s"]
            if vo_dur > 0.1:
                ideal_speed = clip_dur / vo_dur
                speed = max(0.65, min(1.45, ideal_speed))
                adjusted_clip_dur = clip_dur / speed
                if vo_dur > adjusted_clip_dur + 0.08:
                    pad_tail = vo_dur - adjusted_clip_dur

        vf_expr = build_video_filter_chain(sc, w, h, fps=fps, effective_speed=speed, pad_tail_s=pad_tail)

        cmd: list[str] = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
        if trim_start > 0:
            cmd += ["-ss", f"{trim_start:.3f}"]
        cmd += ["-i", src]
        if trim_end > trim_start:
            cmd += ["-t", f"{clip_dur:.3f}"]

        has_vo = bool(vo_path and Path(vo_path).exists())
        mute_orig = bool(sc.get("mute_original", False))
        has_src_audio = bool(sc.get("has_source_audio", True))

        if has_vo:
            cmd += ["-i", vo_path]

        filter_blocks = [f"[0:v]{vf_expr}[vout]"]
        atempo = build_atempo_chain(speed)
        if has_vo and (mute_orig or not has_src_audio):
            filter_blocks.append("[1:a]aresample=48000,aformat=channel_layouts=stereo[aout]")
        elif has_vo and has_src_audio:
            orig_vol = float(sc.get("volume", 1.0)) * 0.22
            a0 = f"[0:a]{atempo + ',' if atempo else ''}volume={orig_vol:.2f},aresample=48000,aformat=channel_layouts=stereo[aorig]"
            a1 = "[1:a]aresample=48000,aformat=channel_layouts=stereo[avo]"
            amix = "[aorig][avo]amix=inputs=2:duration=longest:dropout_transition=2[aout]"
            filter_blocks.extend([a0, a1, amix])
        elif has_src_audio and not mute_orig:
            vol = float(sc.get("volume", 1.0))
            filter_blocks.append(f"[0:a]{atempo + ',' if atempo else ''}volume={vol:.2f},aresample=48000,aformat=channel_layouts=stereo[aout]")
        else:
            # Generate clean silent stereo track so concat never mismatches streams
            cmd += ["-f", "lavfi", "-t", f"{(clip_dur / speed + pad_tail):.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
            sil_idx = 2 if has_vo else 1
            filter_blocks.append(f"[{sil_idx}:a]acopy[aout]")

        cmd += [
            "-filter_complex", ";".join(filter_blocks),
            "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-preset", preset, "-crf", crf, "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "128k" if draft else "192k", "-ar", "48000", "-ac", "2",
            "-shortest",
            str(seg_out),
        ]
        subprocess.run(cmd, check=True)
        rendered_segments.append(seg_out)

    concat_list = cache_dir / f"concat_{'draft' if draft else 'final'}.txt"
    concat_list.write_text("\n".join(f"file '{p.as_posix()}'" for p in rendered_segments), encoding="utf-8")

    merged_raw = cache_dir / f"merged_{'draft' if draft else 'final'}.mp4"
    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "concat", "-safe", "0", "-i", str(concat_list),
            "-c", "copy", str(merged_raw),
        ],
        check=True,
    )

    bgm_path = str(plan.get("bgm") or "").strip()
    lufs = int(plan.get("loudness_lufs") or -14)
    if bgm_path and Path(bgm_path).exists():
        bgm_vol = float(plan.get("bgm_volume") or 0.18)
        duck = bool(plan.get("audio_ducking", True))
        if duck:
            af_mix = (
                f"[1:a]aloop=loop=-1:size=2e+09,volume={bgm_vol:.2f},aresample=48000[bgm];"
                f"[bgm][0:a]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=250[bgmd];"
                f"[0:a][bgmd]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I={lufs}:TP=-1.5:LRA=11[afinal]"
            )
        else:
            af_mix = (
                f"[1:a]aloop=loop=-1:size=2e+09,volume={bgm_vol:.2f},aresample=48000[bgm];"
                f"[0:a][bgm]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I={lufs}:TP=-1.5:LRA=11[afinal]"
            )
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(merged_raw), "-i", bgm_path,
                "-filter_complex", af_mix,
                "-map", "0:v", "-map", "[afinal]",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
                "-movflags", "+faststart", str(out_file),
            ],
            check=True,
        )
    else:
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(merged_raw),
                "-c:v", "copy", "-af", f"loudnorm=I={lufs}:TP=-1.5:LRA=11",
                "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out_file),
            ],
            check=True,
        )

    final_meta = probe_media(out_file)
    return {
        "ok": True,
        "output": str(out_file),
        "format": fmt,
        "width": final_meta.get("width", w),
        "height": final_meta.get("height", h),
        "duration_s": final_meta.get("duration_s", 0.0),
        "size_bytes": final_meta.get("size_bytes", out_file.stat().st_size),
        "draft": draft,
        "clean_frames": bool(plan.get("clean_frames", True)),
        "scene_count": len(scenes),
        "cache_hits": cache_hits,
    }


def _standalone_main(argv: list[str] | None = None) -> int:
    import argparse

    ap = argparse.ArgumentParser(prog="python3 -m rea_video.editor")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_ins = sub.add_parser("inspect")
    p_ins.add_argument("video")

    p_pl = sub.add_parser("plan")
    p_pl.add_argument("sources", nargs="+")
    p_pl.add_argument("--format", default="9:16")
    p_pl.add_argument("--title", default="CineCode Video Edit")
    p_pl.add_argument("--goal", default="")
    p_pl.add_argument("--trim-silence", action="store_true")
    p_pl.add_argument("--crop-mode", choices=("crop", "blur_pad"), default=None)
    p_pl.add_argument("--bgm", default=None)
    p_pl.add_argument("--voice-profile", default=DEFAULT_CLONED_VOICE_SAMPLE)
    p_pl.add_argument("--out-dir", default=None)
    p_pl.add_argument("--no-probe", action="store_true")
    p_pl.add_argument("-o", "--output", default=None)

    p_up = sub.add_parser("update")
    p_up.add_argument("plan")
    p_up.add_argument("--action", default="update_scene")
    p_up.add_argument("--scene", type=int, default=1)
    p_up.add_argument("--format", default=None)
    p_up.add_argument("--trim-start", type=float, default=None)
    p_up.add_argument("--trim-end", type=float, default=None)
    p_up.add_argument("--speed", type=float, default=None)
    p_up.add_argument("--zoom", type=float, default=None)
    p_up.add_argument("--volume", type=float, default=None)
    p_up.add_argument("--mute-original", default=None)
    p_up.add_argument("--crop-mode", default=None)
    p_up.add_argument("--voiceover", default=None)
    p_up.add_argument("--bgm", default=None)
    p_up.add_argument("--bgm-volume", type=float, default=None)
    p_up.add_argument("--source", default=None)
    p_up.add_argument("--order", default=None)

    p_rn = sub.add_parser("render")
    p_rn.add_argument("plan")
    p_rn.add_argument("-o", "--output", required=True)
    p_rn.add_argument("--draft", action="store_true")
    p_rn.add_argument("--no-cache", action="store_true")

    args = ap.parse_args(argv)
    if args.cmd == "inspect":
        print(json.dumps(probe_media(args.video), ensure_ascii=False, indent=2))
        return 0
    if args.cmd == "plan":
        plan = create_edit_plan(
            sources=list(args.sources),
            fmt=args.format,
            title=args.title,
            goal=args.goal,
            auto_trim_silence=bool(args.trim_silence),
            crop_mode=args.crop_mode,
            bgm_path=args.bgm,
            voice_profile_path=args.voice_profile,
            output_dir=args.out_dir,
            probe_inputs=not bool(args.no_probe),
        )
        out_p = Path(args.output or (Path(plan["output_dir"]) / "edit_plan.json"))
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps({"ok": True, "plan_path": str(out_p.resolve()), "format": plan["format"], "width": plan["width"], "height": plan["height"], "scenes": len(plan["scenes"])}, ensure_ascii=False))
        return 0
    if args.cmd == "update":
        plan_p = Path(args.plan)
        plan = json.loads(plan_p.read_text(encoding="utf-8"))
        upd: dict[str, Any] = {
            "action": args.action,
            "scene_index": args.scene,
            "format": args.format,
            "trim_start": args.trim_start,
            "trim_end": args.trim_end,
            "speed": args.speed,
            "zoom": args.zoom,
            "volume": args.volume,
            "crop_mode": args.crop_mode,
            "voiceover": args.voiceover,
            "bgm": args.bgm,
            "bgm_volume": args.bgm_volume,
            "source": args.source,
        }
        if args.mute_original is not None:
            upd["mute_original"] = args.mute_original.lower() in ("1", "true", "yes")
        if args.order:
            upd["order"] = [int(x.strip()) for x in args.order.split(",") if x.strip()]
        mutate_plan(plan, upd)
        plan_p.write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps({"ok": True, "plan_path": str(plan_p.resolve()), "format": plan["format"], "width": plan["width"], "height": plan["height"], "scenes": len(plan["scenes"])}, ensure_ascii=False))
        return 0
    if args.cmd == "render":
        plan = json.loads(Path(args.plan).read_text(encoding="utf-8"))
        res = render_plan(plan, args.output, draft=bool(args.draft), use_cache=not bool(args.no_cache))
        print(json.dumps(res, ensure_ascii=False))
        return 0
    return 2


if __name__ == "__main__":
    raise SystemExit(_standalone_main())
