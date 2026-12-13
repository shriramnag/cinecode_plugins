---
name: Blender game tools guide
description: LODs, collision, texture baking, share bundles and Hinglish prompts.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Game Dev Pack: LOD, texture bake, share bundles and Hinglish prompts

These tools turn a Blender Forge model into something you can ship, upload or send in a chat.
For bringing an existing mesh in first, see `import-tools` (`blender_import`).
For the whole pipeline in one call, see `blender_game_ready` below.
They all work offline and accept either an existing `model_path` (a folder or `scene.json`) or a new
`prompt`/`kind`.

## blender_lod

Builds a complete level-of-detail ladder and a collision mesh for a game engine.

```json
{"tool":"blender_lod","args":{"prompt":"a red sports car","levels":4,"pivot":"feet"}}
{"tool":"blender_lod","args":{"model_path":"~/blender-forge/red-car-20261205-112924","target_tris":600,"format":"glb_obj"}}
```

Output in `<out_dir>/`:

```text
model-lod0.glb     full-detail mesh (ratio 1.0)
model-lod1.glb     first reduction
model-lod2.glb     second reduction
model-lod3.glb     last reduction
collision.glb      one box hull per material group
lod.json           ratios, triangle counts, files, pivot
README-LOD.txt     import notes for Unity, Godot, Unreal and Three.js
```

- `levels` 2–5 (default 4). `ratios` overrides the ladder with explicit values, highest first.
- `target_tris` sets the triangle budget for the final LOD.
- `pivot`: `feet` (default) centres X/Z and puts the base at Y=0; `center` uses the bounding-box
  centre; `none` keeps the original origin.
- `collision: false` skips `collision.glb`.
- `format`: `glb` (default), `obj`, `glb_obj` or `all`; OBJ output also writes the MTL.

Decimation uses vertex clustering on welded connected components, so wheels, lights and other small
parts survive instead of disappearing. LOD1–LOD3 always have fewer triangles than the level above.

## blender_bake

Bakes the procedural Material Lab look into real PBR textures and a game-ready GLB.

```json
{"tool":"blender_bake","args":{"prompt":"a wooden chair","material":"wood","size":1024}}
{"tool":"blender_bake","args":{"model_path":"~/blender-forge/red-car-20261205-112924/scene.json","size":512,"normal_strength":1.2}}
```

Output:

```text
model-baked.glb         GLB with TEXCOORD_0 + embedded PNG textures
textures/basecolor.png  colour + procedural pattern
textures/normal.png     tangent-space normal map from the height field
textures/orm.png        R=occlusion, G=roughness, B=metallic
bake.json               atlas grid, material groups, stats
README-BAKE.txt         import notes
```

- `size` / `texture_size`: 256, 512, 1024 or 2048. The final square atlas grows if the per-triangle
  grid needs more cells.
- `padding`: bleed-safe border inside each cell (0–0.3, default 0.12).
- `normal_strength`: 0–3, default 0.9.
- `material` / `preset` and `parts` apply Material Lab before baking.
- Patterns: wood, marble, rust, carbon, holo, ice, lava, concrete; other presets bake their PBR
  factors.

Each triangle gets its own atlas cell, so UVs are valid for any engine even though the source mesh
is a non-indexed triangle soup. The baked GLB wires `baseColorTexture`, `normalTexture` and
`metallicRoughnessTexture` and keeps the animation clip when the scene has one.

## blender_share

Creates a WhatsApp/Telegram-friendly bundle with a real ZIP.

```json
{"tool":"blender_share","args":{"prompt":"a low-poly cottage","render":true,"gif":true}}
{"tool":"blender_share","args":{"model_path":"~/blender-forge/red-car-20261205-112924","qr_text":"https://example.com/car"}}
```

Output:

```text
model.glb / model.obj / model.mtl / model.stl
scene.py / preview.html / scene.json / README.txt
render.png        CPU-rendered hero shot
card.png          padded social card with a scannable QR badge
qr.png            standalone QR of a short model summary or qr_text
turntable.gif     optional looping turntable
share.html        self-contained gallery with embedded hero render
share.txt         ready-to-paste message
<name>-share.zip  every file above, one folder inside
```

- `render` (default true), `width`/`height` for the hero.
- `qr` (default true) writes `qr.png` and prints the same code on `card.png`.
- `qr_text` overrides the QR payload with a URL or short text (about 100 bytes).
- `gif` (default false), `gif_size`, `gif_frames`, `gif_fps`.
- `format` controls the mesh formats inside the bundle.
- `camera`, `duration`, `fps`, `resolution` are passed to the preview/scene.

The ZIP writer and QR encoder are dependency-free. The ZIP uses store mode, CRC32, local headers,
central directory and EOCD; the QR uses byte mode with ECC L, versions 1–5. Both work in the bare
worker VM (no `Buffer`, `module` or `require`).

## blender_game_ready

Runs the full pipeline in **one call**: source model → paint → animation → texture bake →
LOD + collision → share ZIP. The source can be a prompt, an existing Blender Forge
`scene.json`, or an imported `.glb`/`.obj`/`.stl` file.

```json
{"tool":"blender_game_ready","args":{"prompt":"a red sports car","material":"carbon","size":1024,"levels":4,"target_tris":600}}
{"tool":"blender_game_ready","args":{"file_path":"~/Download/race-car.glb","material":"wood","animation":"spin","gif":true}}
```

Output in `<out_dir>/`:

```text
model.glb / model.obj / model.stl / scene.py / preview.html / scene.json
textures/basecolor.png, normal.png, orm.png + model-baked.glb + bake.json
lod/model-lod0..3.glb + lod/collision.glb + lod/lod.json
share/ (render.png, card.png, qr.png, share.html, share.txt) + <name>-share.zip
game-ready.json       machine-readable report of every step
GAME-READY.txt        human-readable pack summary
```

- `bake`, `lod`, `share` (default true) skip that step when false.
- Paint runs when `material`/`preset`/`parts` is given; animation runs when `animation` is set.
- `size` is the bake atlas size (default 1024); `levels`, `target_tris`, `pivot` feed the LOD step.
- Import options (`weld`, `normals`, `target_size`, `up_axis`, ...) apply when `file_path` is used.
- `qr`/`qr_text`, `render` and `gif_*` feed the share step; `export_downloads` copies the ZIP.

## Platform presets (Unity / Godot / Unreal / Three.js)

Pass `platform` to `blender_game_ready`, or call `blender_platform` directly. A preset supplies
defaults only — explicit arguments always win.

| Preset | Pivot | LOD levels | Bake size | Collision |
| --- | --- | --- | --- | --- |
| `generic` | feet | 4 | 1024 | yes |
| `unity` | feet | 4 | 1024 | yes |
| `godot` | feet | 4 | 1024 | yes |
| `unreal` | feet | 5 | 2048 | yes |
| `threejs` | center | 3 | 1024 | no |

```json
{"tool":"blender_platform","args":{"platform":"unreal","prompt":"a low-poly cottage","material":"wood"}}
{"tool":"blender_game_ready","args":{"platform":"threejs","prompt":"a friendly robot","levels":2}}
{"tool":"blender_platform","args":{"platform":"unity"}}
```

- With a source (prompt, scene or file) `blender_platform` runs the full game-ready pipeline;
  `game-ready.json` records the effective platform profile.
- With only `platform` it writes `platform.json` + `PLATFORM.txt` describing the profile.
- Aliases: `ue5`, `three`, `webgl` etc. are understood. Unknown values fall back to `generic`.
- Unreal note: the engine works in centimetres and its glTF importer converts from metres —
  do not scale GLBs by 100.
- Three.js note: centre pivot keeps OrbitControls centred; collision is off by default.

## blender_prompt

Parses English, Hinglish and Devanagari prompts before generation.

```json
{"tool":"blender_prompt","args":{"prompt":"ek laal gaadi banao"}}
{"tool":"blender_prompt","args":{"prompt":"neela robot ghumo ke saath"}}
{"tool":"blender_prompt","args":{"prompt":"हरा पेड़"}}
```

Returns:

- `english_prompt` — normalised English text;
- `spec` — kind, style, colour, accent, scale and generated name;
- `camera` / `animation` — detected move and clip;
- `hinglish.matches` — the words that were understood;
- `suggested_args` — ready to pass to `blender_model`;
- `suggested_calls` — starter calls for render, LOD, bake and share.

Recognised model words include `gaadi`/`gadi` (car), `kursi` (chair), `mez`/`table` (table),
`ghar`/`makan` (house), `ped`/`podha` (tree), `talwar` (sword), `batti`/`diya` (lamp),
`hawai jahaz`/`viman` (plane), `insaan`/`aadmi` (human), `challa` (torus), `gola` (sphere) and
`ghana` (cube). Colour words include `laal`, `neela`, `hara`, `peela`, `kaala`, `safed`, `sunehra`,
`chandi`, `narangi`, `gulabi`, `baingani`, `bhura`, `firozi` and the common Devanagari spellings.

## Recommended pipeline

```text
blender_game_ready   (one call: model/import -> paint -> bake -> lod -> share)

blender_prompt  ->  blender_model  ->  blender_paint  ->  blender_bake
                                  ->  blender_lod
                                  ->  blender_share
```

A typical game-ready call sequence:

```json
{"tool":"blender_model","args":{"prompt":"a red sports car","camera":"turntable"}}
{"tool":"blender_paint","args":{"model_path":".../scene.json","material":"carbon","parts":{"wheels":"black"}}}
{"tool":"blender_bake","args":{"model_path":".../scene.json","size":1024}}
{"tool":"blender_lod","args":{"model_path":".../scene.json","levels":4,"target_tris":600}}
{"tool":"blender_share","args":{"model_path":".../scene.json","render":true,"gif":true}}
```

## Engine notes

- **Unity:** import `model-lod*.glb` with UnityGLTF or glTFast; assign `collision.glb` to a Mesh
  Collider; LOD Group switches at your chosen screen percentages.
- **Godot 4:** import the GLBs, add an `LOD` node or use visibility ranges; use the collision mesh
  for a `StaticBody3D`/`RigidBody3D` shape.
- **Unreal:** import GLB via the glTF importer; LODs can be assigned in the Static Mesh editor.
- **Three.js:** load `model-baked.glb` with `GLTFLoader`; use `LOD` from `three/addons` and the
  baked GLB's embedded textures.
