---
name: Blender Forge — real 3D models & camera moves
description: Use the Blender Forge MCP tools to actually generate low-poly 3D models (GLB/OBJ/STL/USD/USDZ/3MF/Minecraft), animated Blender scenes and camera moves from a text prompt, add keyframe animations, apply procedural material presets with per-part colours, build batch asset packs, create game-ready LOD sets with collision meshes, bake PBR texture atlases, share ZIP bundles, import and optimize existing GLB/OBJ/STL files, build one-click game-ready packs (paint + bake + LOD + collision + share) with Unity/Godot/Unreal/Three.js platform presets, export blueprints and exploded views, roll a random model, transfer materials, auto-generate variants, bake texture packs, sprite sheets and smart hero shots, use clay/wireframe/xray/hologram render styles and Diwali/Holi/Christmas/Eid festive packs, auto-layout multi-object scenes, cutaway and mirror/array views, brand-kit watermarks and scale references, smooth-shaded, physically-lit generation (smooth:true or angle-based smart_smooth:true, PBR GGX renders + preview, soft shadows, bloom, colour grades, DOF, fog, edge-wear bakes, clearcoat, 4K bakes), style recipes and weather FX, 3D QR plaques, storyboard sheets, sticker packs, heightmap terrain, bas-relief and assembly/timelapse/LOD-demo GIFs, photo composites, panoramas, waveform sculptures, snow globes, compare cards, filament estimates, AR marker cards and diorama bases, build themed worlds with walkable previews, unfold papercraft nets, run print checks, repair meshes, make model passports and accessibility reports, browse prompt galleries, search/remix model history, extrude 3D text, queue renders, add toon bands/fake AO/voxel/bevel/outline/mood grading, set camera waypoints and per-part sub-animations, parse Hinglish/Hindi prompts, and render PNG stills, 360-degree turntable GIFs or AVI video on the CPU. Use whenever the user asks to make, create or generate a 3D model, prop, vehicle, character, animal, food, furniture, weapon, world, house, tree, robot, mug or product shot; asks for a turntable, orbit, dolly, crane, fly-through or tracking shot; asks for a render, image, thumbnail, animated preview or video; asks to animate a model, paint/recolour it, generate a whole asset pack, make LODs or a collision mesh, bake textures, share a model as a ZIP, import a GLB/OBJ/STL file and clean/decimate/rescale it, print it, repair it, make a papercraft net, check accessibility, remix an old model, or write a prompt in Hinglish/Hindi; asks for Blender Python (bpy) or help building/debugging Blender for Android. Always call the Core hub with tool:"model" instead of only describing a model.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Blender Forge

Blender Forge turns a sentence into **real geometry on disk**: a glTF binary (`.glb`), OBJ + MTL,
binary STL, a ready-to-run Blender Python scene, a self-contained WebGL preview and a `scene.json`
that remembers everything.

## Golden rule

When the user asks for a model — "make me a car model", " ek red sports car banao", "create a
wooden chair" — **call `blender_core` with `{tool:"model", ...}` immediately**. Never answer with a description, a code
snippet or an offer to generate it later. Generate it, then report the saved files and folder.

The only exception is when the user is clearly asking a question *about* 3D work rather than asking
for an asset. When in doubt, generate.

## Tools (legacy reference)

These are the original tool names. Ask `blender_tools` for the matching hub action, or call the exact name through `blender_call`.

| Tool | What it does |
| --- | --- |
| `blender_model` | Builds a model and writes GLB, OBJ+MTL, STL, `scene.py`, `preview.html`, `scene.json`, `README.txt`. Start here. Pass `smooth:true` for smooth shading. |
| `blender_camera` | Rebuilds an existing model from `scene.json` and rewrites `scene.py` + `preview.html` with another camera move. |
| `blender_script` | Writes only the Blender Python scene (`scene.py`) for an existing or new model. |
| `blender_preview` | Writes only the offline WebGL viewer (`preview.html`). |
| `blender_render` | Renders PNG stills (hero/front/side/rear/top/isometric) and a looping 360° turntable GIF on the CPU. No Blender or WebGL needed. |
| `blender_animation` | Adds a real keyframe clip (spin, hover, bob, pulse, tumble, sway, drive, walk, float, pop) to a model: animated GLB, `animation.json`, keyed `scene.py` and a playing preview. |
| `blender_paint` | Applies one of 17 procedural PBR presets (wood, marble, rust, chrome, gold, carbon, glass, neon, lava…) plus per-part colours (`body`, `wheels`, `windows`, `rims`…). |
| `blender_batch` | Builds up to 30 models in one call with numbered folders, `pack.json`, `pack.html` gallery and `contact-sheet.png`. |
| `blender_lod` | Builds `model-lod0..3.glb`, `collision.glb`, `lod.json` and engine-ready pivots. |
| `blender_bake` | Bakes Material Lab patterns into `basecolor.png`, `normal.png`, `orm.png` and a textured GLB with `TEXCOORD_0`. |
| `blender_share` | Writes a hero render, social card with a scannable QR, optional GIF, `share.html`, `share.txt` and a WhatsApp-friendly ZIP. |
| `blender_game_ready` | One call: generate/import → paint → animate → bake textures → LODs + collision → share ZIP, with `game-ready.json`. |
| `blender_platform` | Applies a Unity/Godot/Unreal/Three.js profile (pivot, LOD levels, bake size, collision) and runs the game-ready pipeline; profile-only mode writes `platform.json`. |
| `blender_blueprint` | Orthographic front/side/top SVG technical drawing with metre dimensions. |
| `blender_exploded` | Exploded view: groups offset apart, with hero render and per-part offsets. |
| `blender_random` | Seeded dice roll for kind/style/colour/camera/animation; optional game-ready pipeline. |
| `blender_transfer` | Copies material groups from one scene into another. |
| `blender_variants` | Seeded colour/preset variations of one model with contact sheet + gallery. |
| `blender_sprite` | Turntable or multi-view sprite-sheet PNG with grid metadata. |
| `blender_texture` | Standalone procedural PBR texture maps (wood, marble, carbon…). |
| `blender_hero` | Best-angle hero shot chosen by silhouette coverage. |
| `blender_cutaway` | Clips a model with a plane (axis/at/keep) and writes section GLB + render. |
| `blender_array` | Mirror/flip across an axis plane or centred grid of copies. |
| `blender_brand` | Hero render with a burnt-in name/tagline brand bar. |
| `blender_measure` | Model next to a 1.87 m human silhouette + 0.5 m ruler for true scale. |
| `blender_qr3d` | Extruded, scannable 3D QR plaque (modules as real geometry) + 2D qr.png. |
| `blender_storyboard` | All camera views on one labelled contact sheet. |
| `blender_sticker` | Transparent-background stickers with white outline. |
| `blender_terrain` | Biome-coloured heightfield terrain from a PNG heightmap or seeded noise. |
| `blender_relief` | Photo/PNG bas-relief plaque mesh (height = luminance). |
| `blender_assembly` | Exploded-view assemble/disassemble looping GIF. |
| `blender_timelapse` | Day-cycle light-orbit looping GIF. |
| `blender_lod_demo` | LOD levels ping-pong GIF with burnt-in triangle labels. |
| `blender_composite` | Model render alpha-blended onto a PNG photo (with ground shadow). |
| `blender_panorama` | Seamless cylindrical 360° panorama from turntable strips. |
| `blender_wave` | WAV waveform extruded as a printable sculpture. |
| `blender_snowglobe` | Model inside a glass snow globe with seeded flakes. |
| `blender_compare` | Left/right specs on one labelled comparison card. |
| `blender_estimate` | Filament grams/metres/time/cost from mesh volume. |
| `blender_marker` | Printable AR marker card with QR + model hero. |
| `blender_diorama` | Model on a soil/grass diorama base with mini trees. |
| `blender_world` | Builds a themed low-poly world (city/farm/scifi/fantasy) with roads, buildings, trees, rocks, a **walkable WASD preview** and a collision STL. |
| `blender_papercraft` | Unfolds a model into a printable A4 cut-and-fold net with numbered parts and glue tabs. |
| `blender_printcheck` | Checks watertightness, non-manifold edges, overhangs and thin walls; writes a print report, 3MF, split parts and bed layout. |
| `blender_meshdoctor` | Repairs a mesh: weld, fill holes, remove duplicate/degenerate faces, unify normals, then re-check printability. |
| `blender_passport` | A4 model spec sheet: hero render, palette swatches, triangle/vertex counts, bounds, prompt and QR. |
| `blender_prompts` | 45-prompt gallery by category plus a deterministic daily challenge. |
| `blender_history` | Lists/searches every `blender_model` build in `history.json` and remixes one by id or index. |
| `blender_accessibility` | WCAG contrast score and protanopia/deuteranopia/tritanopia simulations with fixes. |
| `blender_text3d` | Extrudes pixel-font letters into a real 3D sign with GLB/OBJ/STL and preview. |
| `blender_queue` | Renders up to 9 prompts in one pass with individual PNGs, a contact sheet and `queue.json`. |
| `blender_prompt` | Parses Hinglish/Hindi prompts and returns a ready-to-use `model` action call. |
| `blender_import` | Loads a GLB/OBJ/STL file, welds vertices, rescales/decimates and fixes the pivot; the result feeds paint/LOD/bake/share. |
| `blender_sceneComposer` | Combines multiple models into one scene with a combined `scene.py` and `scene.json`. |
| `blender_android` | Returns exact commands and traps for building, packaging, installing and debugging the Blender for Android port. |
| `blender_catalog` | Lists supported model families, car styles, camera presets, render views and formats. |
| `blender_selftest` | Builds a test car in memory and checks GLB/OBJ/STL/Python/HTML output. Run it if something looks broken. |

## Quick workflows

**A model**
```json
{"prompt": "a red sports car", "camera": "orbit"}
```
`blender_model` picks the kind and style from the prompt. Pass `kind`, `style`, `color` or
`accent_color` to override an inference. Prompt colour words and `#RRGGBB` values are understood.

**A camera change on an existing model**
```json
{"model_path": "~/blender-forge/red-car-20261205-112924/scene.json", "camera": "turntable", "duration": 8}
```
A folder also works. The tool rebuilds the same geometry deterministically and rewrites the scene.

**A model plus a camera move in one call**
```json
{"prompt": "a friendly blue robot", "camera": "crane", "duration": 6, "resolution": 1080}
```

**Blender Python only**
```json
{"prompt": "a wooden dining chair", "camera": "dolly"}
```

**A PNG render or turntable GIF**
```json
{"model_path": "~/blender-forge/red-car-20261205-112924/scene.json", "view": "all", "format": "both", "background": "studio"}
```
`view` accepts `hero`, `front`, `side`, `rear`, `top`, `isometric` or `all`; `format` accepts `png`,
`gif` or `both`. Use `background: "transparent"` for alpha PNGs. `width`/`height` set the PNG size;
`gif_size`, `gif_frames` and `gif_fps` control the turntable.

**An animated model**
```json
{"prompt": "a red sports car", "animation": "spin", "duration": 4}
```
`animation` accepts `spin`, `hover`, `bob`, `pulse`, `tumble`, `sway`, `drive`, `walk`, `float`,
`pop` or `none`. The clip is written to the GLB as `BF_<preset>`, keyed in `scene.py` on
`BlenderForge_AnimRoot`, and played live in `preview.html`. Add `model_path` to animate an existing
model; `amplitude` scales the motion, `loop` overrides looping.

**A material change**
```json
{"model_path": "~/blender-forge/red-car-20261205-112924/scene.json", "material": "gold", "parts": {"wheels": "black", "windows": "#88CCFF"}}
```
17 presets: `original`, `wood`, `marble`, `rust`, `chrome`, `gold`, `copper`, `carbon`, `glass`,
`ceramic`, `rubber`, `neon`, `holographic`, `ice`, `lava`, `concrete`, `obsidian`. `parts` takes
`body`, `wheels`, `rims`, `windows`, `lights`, `roof`, `leaves`, `trunk`, `trim` and more, as an
object or a `"body:red, wheels:black"` string. Existing animations are preserved.

**A batch asset pack**
```json
{"prompts": ["a red sports car", "a friendly blue robot", "a low-poly pine tree"], "name": "game-jam-pack", "material": "wood", "animation": "hover"}
```
Each prompt becomes a numbered folder with the full file set and a `thumb.png`. The pack gets
`pack.json`, a portable `pack.html` gallery and a single `contact-sheet.png`. Max 30 items; failed
items are reported without aborting the pack.

**A game-ready LOD set**
```json
{"prompt": "a red sports car", "levels": 4, "target_tris": 600, "pivot": "feet"}
```
Writes `model-lod0..3.glb`, `collision.glb`, `lod.json` and `README-LOD.txt`. The pivot is fixed so
the model stands at the origin in Unity, Godot, Unreal or Three.js. `format: "glb_obj"` also writes
OBJ+MTL copies.

**A baked texture atlas**
```json
{"prompt": "a wooden chair", "material": "wood", "size": 1024}
```
Writes `textures/basecolor.png`, `textures/normal.png`, `textures/orm.png` and `model-baked.glb`
with `TEXCOORD_0` and embedded PNG textures. Works with an existing `model_path`; the original
`model.glb` is untouched.

**A share bundle**
```json
{"prompt": "a low-poly cottage", "render": true, "gif": true}
```
Writes a hero `render.png`, padded `card.png` with a scannable QR badge, `qr.png`, optional
`turntable.gif`, `share.html`, `share.txt` and a real ZIP containing every file — ready to send on
WhatsApp or Telegram. Pass `qr_text` to encode a URL, or `qr: false` to skip the QR.

**Import & optimize an existing file**
```json
{"file_path": "~/Download/my-car.glb", "target_tris": 2000, "target_size": 2, "pivot": "feet"}
```
Writes the usual Blender Forge scene folder plus `README-IMPORT.txt` and an `import` report
(before/after triangles, welded vertices, scale factor). `scene.json` stores the imported mesh,
so `blender_paint`, `blender_lod`, `blender_bake` and `blender_share` work on it directly.
Use `scale: 0.01` for millimetre STLs and `"up_axis": "z"` for Z-up OBJ/STL exports.

**A one-click game-ready pack**
```json
{"prompt": "a red sports car", "material": "carbon", "size": 1024, "levels": 4, "target_tris": 600}
```
Paints, bakes a texture atlas, builds LODs + collision and writes a share ZIP in one call.
Works from a prompt, an existing `scene.json`, or `file_path` to a GLB/OBJ/STL. Set
`bake`/`lod`/`share` to false to skip a step. See `game-tools` for details.

**A platform preset pack**
```json
{"platform": "unreal", "prompt": "a low-poly cottage", "material": "wood"}
```
Applies the Unreal profile (feet pivot, 5 LODs, 2048px bake) as defaults and runs the whole
game-ready pipeline. `platform` also works inside `blender_game_ready`; explicit `pivot`,
`levels`, `size` etc. always override the preset. See `game-tools` for the profile table.

**Ten-Pack extras (v2.0)**
```json
{"tool":"blender_blueprint","args":{"prompt":"a red sports car"}}
{"tool":"blender_random","args":{"seed":42}}
{"tool":"blender_batch","args":{"festival":"diwali"}}
{"tool":"blender_render","args":{"prompt":"a friendly robot","render_style":"clay"}}
```
Blueprint SVGs, exploded views, seeded dice rolls, festive batch packs and clay/wireframe/
xray/hologram renders — plus material transfer, auto variants, sprite sheets, standalone
texture packs and smart hero shots. See `pack-tools` for all ten.

**Pack 2.1 extras**
```json
{"tool":"blender_sceneComposer","args":{"prompt":"a red car and a blue robot and a pine tree","layout":"grid"}}
{"tool":"blender_cutaway","args":{"model_path":".../scene.json","axis":"x","at":0.5}}
{"tool":"blender_brand","args":{"prompt":"a red sports car","brand_name":"My Garage","tagline":"Est 2026"}}
{"tool":"blender_measure","args":{"prompt":"a low-poly cottage"}}
```
Auto-layout scenes, cutaway sections, mirror/array copies, branded renders and scale
references. See `pack-tools` (Pack 2.1 section).

**Hinglish prompt parsing**
```json
{"prompt": "ek laal gaadi banao"}
```
Returns the normalised English prompt, kind (`car`), colour (`#D62828`), camera, animation and a
ready-to-use `model` action call. Use it when the user writes in Hinglish/Hindi or when you want a
reliable generation plan.

**Blender for Android help**
```json
{"task": "repackage", "config": "full", "serial": "emulator-5554"}
```

## Model families

`car` (styles: `sports`, `sedan`, `suv`, `pickup`, `race`), `chair`, `table`, `house`, `tree`
(broadleaf or pine), `robot`, `mug`, `sword`, `lamp`, `rocket`, `plane`, `human`, `cube`,
`sphere`, `torus`, `abstract`. `auto` infers the kind from the prompt.

Aim for 200–5,000 triangles per prop; the library currently produces roughly 12–2,200 triangles.
Pass `scale` (0.05–100) to resize in metres.

## Camera presets

`orbit` (default), `turntable`, `dolly`, `crane`, `flythrough`, `tracking`, `static` (hero 3/4),
`top`, `isometric`. Aliases such as `360`, `push in`, `fly by`, `overhead`, `iso` are accepted.
`duration` is seconds (1–60, default 6), `fps` 12–60 (default 24), `resolution` 360–4096 (default 1080).

## Files and folders

Default output: `~/blender-forge/<slug>-<YYYYMMDD-HHMMSS>/`
Default phone copy: `/sdcard/Download/BlenderForge/<slug>/`

Every generated folder contains:

| File | Purpose |
| --- | --- |
| `model.glb` | glTF 2.0 binary — Blender, Godot, Unity, Three.js, any glTF viewer |
| `model.obj` / `model.mtl` | Universal mesh + materials for older tools and slicers |
| `model.stl` | Binary STL for 3D printing |
| `model.usda` / `model.usdz` | USD text scene and 64-byte-aligned USDZ package |
| `model.3mf` | Slicer-ready 3MF package |
| `model-minecraft.json` | Minecraft Java block model |
| `turntable.avi` | Uncompressed BI_RGB AVI video |
| `spin.html` / `ar.html` | 360° spin page and AR model-viewer page |
| `scene.py` | Blender 4.x/5.x Python: mesh, materials, lights, ground, animated camera |
| `preview.html` | Offline WebGL viewer with all nine camera presets; no internet needed |
| `render.png` / `render-<view>.png` | CPU-rendered PNG stills; transparent background supported |
| `turntable.gif` | Looping 360° turntable for chat, thumbnails and product previews |
| `scene.json` | Prompt, colours, scale, camera and file paths for regeneration |
| `README.txt` | Human-readable summary and open instructions |

`out_dir` accepts `~/…`, `/sdcard/…` or `/storage/emulated/0/…`; any other value becomes a folder
under `~/blender-forge/`. Set `export_downloads: false` to skip the `/sdcard/Download` copy.

## Reporting to the user

After a call, report in the user's language:

1. what was generated (kind/style, triangle count, size in metres);
2. the folder path and the key files — for renders, name the PNG view(s) and the GIF;
3. the one-line next step — tap `render.png` or `turntable.gif` for an instant look, tap
   `preview.html` to orbit, or open `scene.py` in Blender and press **Alt+P**, then **Space**.

Do not paste the whole `scene.py` or base64 data. Do not claim a file exists unless the tool result
contains its path.

## Guides (separate skills)

Each guide below is also its own skill. Load it with `get_skill` when the task needs more than the
quick path:

| Skill | When |
| --- | --- |
| `blender-modeling` | Prompt patterns, styles, colours, scale, material palette, quality checks, extending the library |
| `blender-cameras` | Choosing and tuning camera moves, preview controls, animation and render settings |
| `blender-studio-tools` | Animation presets, Material Lab presets and per-part colours, batch packs, combining tools |
| `blender-v4-studio` | v4.0.0 pack: parametric architecture, procedural kits, character/vehicle labs, motion clips, material FX, mesh check, print/craft kit, level, panel and recipe tools, six new model families, worlds, papercraft, print check, mesh doctor, passport, accessibility, prompts, history/remix, 3D text, queue, USD/USDZ/3MF/Minecraft/AVI, waypoints, sub-animations |
| `blender-game-tools` | LODs, collision, baking, share bundles and Hinglish prompts |
| `blender-import-tools` | GLB/OBJ/STL import, welding, rescaling, decimation and pivot fixes |
| `blender-pack-tools` | Blueprint, exploded, dice, transfer, variants, sprite, texture and hero tools |
| `blender-scene` | How `scene.py` works, axis conversion, materials/lights, EEVEE, rendering, importing GLB |
| `blender-android` | Building, packaging, installing and crash-debugging Blender for Android |
| `blender-3d-model-animation` | Low-poly modelling conventions, GLB/Three.js/Bpy animation guidance |
| `blender-files-and-paths` | Output layout, paths, scene.json editing, cleanup and sharing |

Reference material copied from the Blender for Android source is in `reference/`; see
`reference/README.md` for attribution and licence notes.

## Failure behaviour

- If a tool returns `isError: true`, read `error`, fix the arguments and retry once.
- `Provide model_path (…)` means the camera/script/preview tool had neither an existing scene nor a
  prompt/kind. Pass one.
- `Not a Blender Forge scene.json` means the path is wrong or the JSON was edited. Run
  `blender_model` again for a fresh scene.
- If exports look corrupt, call `blender_selftest` and report the failing check.
