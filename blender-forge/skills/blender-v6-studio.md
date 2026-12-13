---
name: Blender v6 studio guide
description: v6.0.0 pack: auto-rig and skeletal animation, material scanner, scene director 2.0, game export 2.0, photo to 3D, 3D print pro, destruction and physics bake, shot sequencer, Blender bridge add-on and model doctor 2.0.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# v6.0.0 studio pack: rigging, scanning, directing, exporting and finishing

All ten v6 tools write real files to disk. They accept a `prompt`/`kind`, an existing
`file_path` (`.glb`, `.obj`, `.stl`) or a `model_path` (a Blender Forge folder or its
`scene.json`). Every tool also writes the usual `model.glb`, `model.obj`/`model.mtl`,
`model.stl`, `preview.html`, `scene.py`, `scene.json` and `README.txt` through the shared
model pipeline, plus its own report and extras.

```json
{"tool":"blender_rig","args":{"prompt":"a friendly blue robot","clips":"idle,walk,run,wave"}}
{"tool":"blender_materialscan","args":{"file_path":"/sdcard/Pictures/brick.png","tile_size":512}}
{"tool":"blender_director","args":{"prompt":"cozy living room with sofa, table, lamp and plant"}}
```

## 1. `blender_rig` — auto-rig + skeletal animation

Builds a real bone hierarchy from the model bounds, computes four-influence skin weights and
exports a skinned GLB with `JOINTS_0`/`WEIGHTS_0` and named animation clips.

| Argument | Values |
| --- | --- |
| `rig_type` | `auto` (default), `humanoid`, `quadruped`, `generic` |
| `clips` | `idle,walk,run,wave,jump,dance` (comma list or array) |
| `fps` | default 24 |
| `duration` | optional seconds override |

Outputs: `model-rigged.glb`, `rig.json` (bones, parents, per-frame quaternion keys), `rig.py`
(imports the rig and adds a camera/light), `README-RIG.txt`.

```json
{"tool":"blender_rig","args":{"prompt":"a brown dog","rig_type":"quadruped","clips":["walk","run","idle"]}}
```

Clips are named `BF_Idle`, `BF_Walk`, `BF_Run`, `BF_Wave`, `BF_Jump`, `BF_Dance`. Use
`blender_motion` for simple part-transform clips; use `blender_rig` when the user asks for
bones, a skeleton, a skinned character or animation for Unity/Godot/Three.js.

## 2. `blender_materialscan` — photo to seamless PBR material

Scans a PNG photo into a tileable material: `albedo.png`, `normal.png`, `roughness.png`,
`ao.png`, `height.png` and `orm.png`, plus `material.py` (Blender node tree), `material.mtl`,
`material.html` (offline swatch page), `material.json` and `material-preview.glb`.

| Argument | Values |
| --- | --- |
| `file_path` | PNG photo (required) |
| `tile_size` | 128–1024, default 512 |
| `contrast` | 0.2–2.5, default 1.05 |
| `metallic` | 0–1 |
| `roughness` | 0.05–0.98, default 0.55 |
| `normal_strength` | default 2.6 |
| `apply_model_path` | optional model/folder to wrap in the material |
| `apply_prompt` | optional prompt to build and texture |

```json
{"tool":"blender_materialscan","args":{"file_path":"/sdcard/Pictures/wood.png","apply_prompt":"a wooden chair"}}
```

`analysis` returns `average_color`, `seam_score` and the five dominant colours.

## 3. `blender_director` — Scene Director 2.0

Parses a room prompt into furniture/props, scales each item to metres, floor-snaps and places
them in a collision-free grid, then adds floor, back wall and left wall. Writes
`director.json` (items, room size, lighting, cameras), individual `assets/*.glb`,
`assets/index.json`, `layout-top.png`, `director.py` and the full scene GLB.

Recognised kinds: `sofa`, `table`, `chair`, `lamp`, `bed`, `bookshelf`, `tvstand`, `tree`,
`flower`, `rock`, `mug`, `furniture`. Presets: `living`, `bedroom`, `office`, `cafe`,
`garden`, `shop`.

```json
{"tool":"blender_director","args":{"prompt":"a cafe with tables, chairs, mugs and a plant","room":true}}
{"tool":"blender_director","args":{"items":[{"kind":"sofa","color":"#B08968"},{"kind":"table"},{"kind":"lamp"}],"per_row":3}}
```

## 4. `blender_gameexport` — Game Export 2.0

Exports engine-ready packages with an LOD ladder, box collision mesh, sockets and a manifest.

| Argument | Values |
| --- | --- |
| `engine` | `all` (default), `unity`, `godot`, `unreal`, or comma list |
| `pivot` | `feet` (default), `center`, `none` |
| `scale` | uniform metres multiplier |
| `lods` | 1–5, default 4 |
| `collision` | default true |

Outputs: `lods/model-lod0..N.glb`, `collision/model-collision.glb`, `sockets.json`,
`game.json`, `unity/Assets/BlenderForge/<slug>/` (model + `.meta` + editor prefab script),
`godot/model.tscn`, `unreal/unreal_import.py` and per-engine README files.

```json
{"tool":"blender_gameexport","args":{"prompt":"a low-poly cottage","engine":"all","pivot":"feet"}}
```

## 5. `blender_photogram` — photo to 3D

Builds a closed, UV-mapped photo statue from a front silhouette and optional side photo.
The background is removed by alpha or corner-colour flood fill, the silhouette is sampled on
a grid and extruded to a depth profile.

| Argument | Values |
| --- | --- |
| `file_path` | front PNG (required) |
| `file_path_side` | optional side PNG |
| `resolution` | grid 24–128, default 64 |
| `width_m` | default 1 |
| `depth_ratio` | 0.2–3, default 0.62 without a side photo |
| `texture_size` | 256–1536, default 768 |

Outputs: `model-textured.glb`, `texture.png`, `photo3d.json`, `photo.html`, plus STL for
printing. Best results: a clean, high-contrast silhouette on a plain background.

## 6. `blender_printpro` — 3D Print Pro

Adds print-shop outputs on top of `blender_printcheck`:

- `model-print.stl` — solid model in millimetres
- `model-hollow.stl` / `.glb` — double wall with drain holes (`wall_mm`, `drain_holes`)
- `supports.stl` / `.glb` — support pillars under downward faces (`max_supports`)
- `tolerance-test.stl` — clearance coupon (`clearance_mm`)
- `hinge-test.stl` — print-in-place hinge coupon
- `bed-layout.3mf` / `.stl` / `.json` / `bed-preview.png`
- `colors/*.stl` + `colors.json` — one part per material colour
- `print-in-place.3mf` when `print_in_place:true`

```json
{"tool":"blender_printpro","args":{"prompt":"a low-poly dragon","wall_mm":1.6,"clearance_mm":0.25,"drain_holes":3}}
```

## 7. `blender_destroy` — destruction and physics bake

Modes: `shatter` (Voronoi-style fragments), `slice` (grid), `bullet` (boolean holes) and
`drop` (one body per part). Fragments are capped and written individually.

Outputs: `fragments/shard-XX.glb`, `physics-bake.json` (per-frame position/rotation),
`bake.py` (real Blender rigid-body bake), `physics-bake.gif` and `destroy.json`.

```json
{"tool":"blender_destroy","args":{"prompt":"a stone tower","mode":"shatter","fragments":14,"duration":2.5}}
```

## 8. `blender_sequencer` — shot sequencer

Renders a multi-shot sequence with Ken Burns zoom/pan, optional crossfades, pixel titles and
subtitles. Writes `frames/frame-XXXX.png`, `frames/index.json`, `sequence.gif`,
`sequence.avi`, `storyboard.png`, `shotlist.json` and `sequence.html`.

```json
{"tool":"blender_sequencer","args":{"prompt":"a red sports car","shots":[{"view":"hero","title":"INTRO","subtitle":"Blender Forge"},{"view":"side","title":"PROFILE"},{"view":"top","title":"LAYOUT"}],"fps":12}}
```

`view` accepts the normal camera presets (`hero`, `front`, `side`, `top`, `back`, `iso`, …).

## 9. `blender_addon` — Blender bridge add-on

Generates an installable Blender 4.2+ add-on ZIP (`blender_forge_bridge.zip`) with:

- `__init__.py` — preferences, Import Latest GLB, Import All GLBs, Apply Forge Material, Forge sidebar panel
- `blender_manifest.toml` — extension manifest
- `README.txt` / `install.txt`
- optional `assets/model.glb` and `assets/scene.py`

```json
{"tool":"blender_addon","args":{"prompt":"a low-poly cottage","include_model":true}}
```

Install: Blender → Edit → Preferences → Get Extensions → Install from Disk → choose the ZIP.
Older Blender: Add-ons → Install. Then open the N sidebar and the Forge tab.

## 10. `blender_retopo` — Model Doctor 2.0

Repairs, remeshes, unwraps and bakes in one pass:

1. weld + fill holes + unify normals (`weld`, `fill_holes`)
2. optional voxel remesh (`voxel` 5–22) or decimation (`target_tris`)
3. smooth/smart smooth (`smooth`, `smart_smooth`, `smooth_angle`)
4. box/atlas UV unwrap (`unwrap`)
5. PBR bake (`bake`, `texture_size`)

Outputs: `model.glb`, `model-textured.glb`, `basecolor.png`, `normal.png`, `orm.png`,
`retopo.json`, `REPORT.md` (before/after table + print check) and `retopo.py`.

```json
{"tool":"blender_retopo","args":{"model_path":"~/blender-forge/broken-statue","target_tris":3000,"texture_size":1024}}
```

## Combining tools

- Rig a scanned/generated character, then run `blender_gameexport` for Unity/Godot.
- `blender_materialscan` → `apply_model_path` → `blender_retopo` for a textured game asset.
- `blender_director` → `blender_sequencer` for a room fly-through.
- `blender_printpro` → `blender_destroy` is not a print workflow; keep destruction for games/FX.
- `blender_photogram` + `blender_printpro` turns a photo into a printable statue.

## Quality checks

- Verify GLB magic `glTF` and animation/skin data in `rig.json`.
- Open `material.html`, `sequence.html`, `storyboard.png`, `layout-top.png` and `REPORT.md`.
- Print tools write millimetre STLs; import them into PrusaSlicer/Cura/Bambu Studio.
- Game exports are metres with a feet pivot by default; Unreal may need ×100 or
  "Convert Scene Unit".
