---
name: REA Video
description: Reverse-engineer any video shot by shot (live action vs AI vs 3D/code render), generate layered VIDEO.md breakdowns and report.html, split audio stems (vocals/music/effects), and create remake plans using rea-video CLI and ffmpeg.
---

# REA Video — Reverse-Engineer Any Video

`rea-video` breaks down reference videos shot by shot to determine whether each segment was filmed live, AI-generated, avatar/lip-sync, 3D-rendered, animated, screen-recorded, or code/template-rendered, extracts layered `VIDEO.md` + `report.html` specs, separates audio stems (`vocals.wav`, `music.wav`, `effects.wav`), detects magic/twist moments, and builds remake plans.

Detail files (read with `get_skill_file`, skill name `rea-video`):

| File | Purpose |
| --- | --- |
| `SKILL.md` | Full step-by-step agent workflow (visual review, `VIDEO.md`, `moments`, `remake`) |
| `references/setup.md` | Installing CLI dependencies, `ffmpeg`, VLM endpoints, and models |
| `references/taxonomy.md` | Shot classification definitions & AI edit categories |
| `references/audio.md` | Stem separation, BGM/SFX detection, and ASR notes |
| `references/review.md` | Visual shot verification schema (`review_tasks.json` / `review_answers.json`) |
| `references/output-template.md` | How to present the breakdown to the user |
| `references/materials.md` | Identifying real vs reference assets for remakes |
| `references/remake.md` | Model-aware batching and remake planning (`intent.yaml`) |
| `references/remake-tools.md` | Available remake generators (`capsule-cinema`, `ChatCut`, DIY, Remotion) |
| `references/capsule-cinema.md` | Automating AI shot generation with `capsule-cinema` |
| `references/chatcut.md` | Remaking with ChatCut |
| `references/code-render.md` | Rebuilding code/UI motion graphics in Remotion |
| `references/diy.md` | Filming plan for live-action shots |
| `references/memory.md` | Remembering user preferences and shot corrections (`rea-video prefs` / `correct`) |

## 1. Check `rea-video` first

Run in the terminal:

```bash
command -v rea-video && rea-video --help >/dev/null
```

If `rea-video` is missing, tell the user:
- Open **Settings → REA → REA Video · Reverse-Engineer Videos** and tap **Install CLI + ffmpeg**, **or**
- Approve installing it inside Ubuntu via the plugin setup script.

## 2. Standard workflow (works offline/free or with VLM)

1. Check user preferences & past corrections:
   ```bash
   rea-video memory
   ```
2. Survey cuts, transitions & keyframes first (when reviewing images manually without a VLM), or run full breakdown:
   ```bash
   rea-video decompose /path/to/video.mp4 -o out/ref --lang en
   rea-video summary out/ref/breakdown.json
   ```
   Use `--vlm` if `GEMINI_API_KEY` or `REA_VLM_API_KEY` is configured.
3. Read `out/ref/VIDEO.md` (and `out/ref/video/*`) layer by layer instead of dumping huge JSON files. If the agent can inspect images, also read `out/ref/review_tasks.json`, fill `out/ref/review_answers.json`, and run:
   ```bash
   rea-video apply-review out/ref --by agent
   ```
4. Useful extra commands:
   - Audio only (vocals / music / sound effects): `rea-video stems /path/to/video.mp4 -o out/ref`
   - Special moments (magic trick reveal, climax, goof): `rea-video moments out/ref`
   - Metadata / AIGC / C2PA check: `rea-video probe /path/to/video.mp4`
   - Export printable PDF: `rea-video pdf out/ref`

## 3. Automated AI Video Editing (`rea-video edit`)

Supports **clean visual frames** (`clean_frames=true`, `burn_subtitles=false` by default — never burn on-screen captions unless the user explicitly asks), **YouTube Shorts Vertical 9:16 (1080x1920)** AND **Long-Form Landscape 16:9 (1920x1080)**, automatic silence trimming, Cloned Voice sync (`/data/user/0/ai.antigem/files/home/projects/user_voice/shriram_cloned_voice_sample.mp3`), BGM `sidechaincompress` ducking, `-14 LUFS` loudness normalization, and per-scene hash caching:

```bash
# Inspect any clip
rea-video edit inspect input.mp4

# Build 9:16 Shorts OR 16:9 Long Video edit plan (auto silence trim + smart crop/blur_pad)
rea-video edit plan clip1.mp4 clip2.mp4 --format 9:16 --trim-silence -o out/edit_plan.json
rea-video edit plan clip1.mp4 clip2.mp4 --format 16:9 --trim-silence -o out/edit_plan_long.json

# Tweak a scene (trim, speed, zoom, voiceover audio, switch 9:16 <-> 16:9, delete/reorder)
rea-video edit update out/edit_plan.json --scene 1 --speed 1.15 --voiceover scene1_vo.mp3

# Fast draft preview vs full 1080p clean final render
rea-video edit render out/edit_plan.json --draft -o out/preview.mp4
rea-video edit render out/edit_plan.json -o out/final.mp4
```

Read `SKILL.md` (`get_skill_file(name="rea-video", file="SKILL.md")`) before running a full breakdown so all classification, performance, narrative, and remake rules are followed, and always reply in the user's language.
