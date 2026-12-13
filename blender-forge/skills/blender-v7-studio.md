---
name: blender-v7-studio
description: Use the Blender Forge v7.0.0 tools for anime 3D packs, the live Blender Bridge 2.0 queue, toon/outline renders, multi-view photo-to-3D, the asset library and one-call environment scatter.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Blender Forge v7 Studio

v7.0.0 adds five tools and upgrades photo-to-3D. Every tool returns real files:
GLB/OBJ/STL, PNG renders, `scene.py`/`toon.py`/`wind.py`/`scatter.py` and JSON
metadata. No Blender install is needed to generate the assets; Blender is only
needed for the interactive scene scripts.

## 1. `blender_anime` — anime 3D pack

```json
{ "prompt": "sakura tree in spring wind", "asset": "tree", "species": "sakura",
  "season": "spring", "outline": true, "wind": true }
```

- Assets: `tree`, `grove`, `grass`, `bush`, `cloud`, `pole`, `fence`, `pack`.
- 15 species: sakura, pine, cedar, birch, maple, oak, willow, palm, bamboo,
  cypress, poplar, acacia, baobab, dead, bonsai (or `mixed`).
- Seasons: `spring`, `summer`, `autumn`, `winter` — each changes leaves, grass,
  blossoms and snow.
- Outputs `model.glb`, `render-anime.png`, `wind.py`, `anime.json` and
  `README-ANIME.txt`. `wind.py` imports the GLB, builds cel materials,
  inverted-hull outlines, an anime sky and looping wind keyframes.
- This is the native 3D counterpart of the bundled `anime-scenes` 2D skill.

## 2. `blender_bridge` — Live Bridge 2.0

Generate the add-on:

```json
{ "action": "addon", "prompt": "green tree", "include_model": true }
```

Send a job:

```json
{ "action": "send", "prompt": "orange fox", "job_action": "toon_render",
  "width": 1080, "height": 1080 }
```

Check it:

```json
{ "action": "status", "id": "bf-..." }
```

- Add-on installs in Blender 4.2+ (Extensions > Install from Disk).
- Watches `~/blender-forge/.forge-bridge/queue` every 2 seconds.
- Auto-imports GLB, frames it, adds camera/sun/ground, optionally applies toon
  materials, renders a PNG and writes `status/<id>.json`.
- Job files are plain `.job.json`; processed jobs become `.done.json`, failures
  become `.failed.json`.

## 3. `blender_toon` — Toon & Outline Studio

```json
{ "prompt": "red robot", "preset": "shonen", "speed_lines": true }
```

Presets: `anime`, `ghibli`, `shonen`, `cyberpunk`, `pastel`, `manga`.
Controls: `shade_bands` (2–8), `outline_thickness`, `sky`, `speed_lines`,
`speed_strength`, `bloom`, `ink`, `wind`.

Outputs `model-toon.glb`, `render-toon.png`, `toon.py`, `toon.json` and
`README-TOON.txt`. `toon.py` creates cel shaders with CONSTANT color ramps,
a solidify inverted hull, anime world gradient, bloom compositor and optional
speed-line geometry.

## 4. `blender_photogram` — multi-view photo to 3D

```json
{ "file_path": "front.png", "file_path_side": "side.png",
  "file_path_back": "back.png", "quality": "high", "decimate": 0.2 }
```

- PNG only. JPG/JPEG fails with a clear “Photo must be a PNG file” error.
- Front silhouette builds the mesh; side profile supplies depth; back profile
  makes the relief asymmetric and supplies a real back texture.
- `fill_holes` fills enclosed silhouette holes; `cleanup` removes tiny islands.
- `quality`: draft/fast/standard/high/ultra, plus `decimate` 0–0.75.
- No `width_m` means auto-scale from `target_height_m` (default 1.75 m).
- Outputs `model-textured.glb` (front/back atlas), `model.stl`, `texture.png`,
  `photo3d.json` and `README-PHOTO3D.txt`.

## 5. `blender_library` — Asset Library 2.0

```json
{ "action": "register", "prompt": "blue robot", "tags": "robot,blue",
  "collection": "heroes" }
{ "action": "list", "tag": "robot", "favorite": true }
{ "action": "remix", "id": "blue-robot-1a2b3c", "color": "red", "scale": 1.1 }
{ "action": "pack" }
```

- Registry: `~/blender-forge/.forge-library/index.json`.
- Mesh-hash duplicate detection, tags, favourites, collections, notes, search,
  stats, remix/variants and a portable ZIP (`library.json` + `models/`).
- Every generated model is auto-registered by `writeModelOutputs` (best effort).
- Worker IO cannot list folders, so assets are registered explicitly by path.

## 6. `blender_scatter` — Environment Scatter

```json
{ "prompt": "forest with a pond", "preset": "forest", "density": 1.2 }
```

Presets: `meadow`, `forest`, `autumn`, `winter`, `desert`, `tropical`, `night`,
`mountain`, `cherry`. Override counts with `trees`, `grass`, `bushes`, `rocks`,
`hills`, `clouds`; toggle `path`, `water`, `fence`, `wind`, `outline`.

Outputs a complete environment GLB (terrain bands + scattered props + path +
fence + pond + hills + clouds), `render.png`, `scatter-map.png`, `scatter.py`,
`scatter.json` and `README-SCATTER.txt`. `scatter.py` adds a toon/ghibli sky,
sun, camera and wind keyframes on canopy/grass groups.

## Practical tips

- Use a fixed `seed` for reproducible anime/scatter layouts.
- Keep `outline: false` on huge environments; apply `blender_toon` to a single
  hero asset instead.
- For printing, use `blender_photogram` with `quality:"high"` and then
  `blender_retopo` / `blender_printcheck`.
- Hinglish prompts work: “sakura ka ped banao”, “sundar forest environment”,
  “photo se 3D statue banao”.

## Bonus: 2D anime rain

For a code-drawn rain scene (Remotion, not Blender), use the bundled `anime-rain` skill.
It ships the full Code Frames rain engine: depth-layered rain, splash crowns, rings that
bend a live mirror reflection, leaf/eave drips, koi, lantern light and a shared gust.
Two ready scenes are included — rainy forest pond and rainy engawa.
