---
name: Blender import tools guide
description: GLB/OBJ/STL import, welding, rescaling, decimation and pivot fixes.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Import & Optimize: existing GLB / OBJ / STL files

`blender_import` loads a mesh file that already exists on the phone — downloaded, received on
WhatsApp, or exported from Blender — welds and cleans it, optionally rescales and decimates it,
fixes the engine pivot, and writes a normal Blender Forge scene folder. From that `scene.json`,
`blender_paint`, `blender_lod`, `blender_bake`, `blender_share`, `blender_render` and
`blender_animation` all work on the imported mesh itself.

## blender_import

```json
{"tool":"blender_import","args":{"file_path":"~/Download/my-car.glb"}}
{"tool":"blender_import","args":{"file_path":"/sdcard/Download/prop.obj","target_tris":2000,"target_size":2,"pivot":"feet"}}
{"tool":"blender_import","args":{"model_path":"~/Download/scanned.stl","scale":0.01,"normals":"smooth","material":"wood"}}
```

| Argument | Default | Meaning |
| --- | --- | --- |
| `file_path` / `model_path` | — | `.glb`, `.obj` or `.stl` file. For OBJ a sibling `.mtl` is loaded automatically. |
| `name` | file name | Display name stored in `scene.json`. |
| `weld` | `true` | Merge duplicate vertices (same position/UV/normal). |
| `precision` | `4` | Decimal places for weld comparison. |
| `normals` | `keep` | `keep` source normals, `flat` face normals, or `smooth` vertex normals. |
| `scale` | `1` | Uniform multiplier (use `0.01` for millimetre STLs). |
| `target_size` | — | Scale so the largest side becomes this many metres. |
| `target_tris` | — | Decimate down to at most this many triangles. |
| `pivot` | `feet` | `feet` = X/Z centred, base at Y=0; `center`; `none`. |
| `up_axis` / `z_up` | `y` / `false` | Set `z` for Blender-style Z-up OBJ/STL exports. GLB is always Y-up. |
| `color` | source | Override every material group's colour. |
| `material` / `preset`, `parts` | — | Material Lab preset and per-group colours applied after import. |
| `format`, `camera`, `out_dir`, `export_downloads` | `all`, `orbit` | Same meaning as in `blender_model`. |

Output in `<out_dir>/`:

```text
model.glb / model.obj / model.mtl / model.stl
scene.py / preview.html / scene.json / README.txt
README-IMPORT.txt   before/after stats, materials, next steps
```

The result contains an `import` report: source format, triangles/vertices before and after,
welded vertices, removed degenerate triangles, scale factor, final size and material groups.

## How the mesh is preserved

`scene.json` stores `imported_groups` (positions, normals, indices, UVs and PBR factors of the
optimized mesh) plus a `source` record. Every later tool rebuilds **that** mesh from
`scene.json` — so paint, LOD, bake and share never fall back to a procedural stand-in.
Trade-off: `scene.json` is larger for big imports (roughly the size of the mesh data as JSON).

## Pipelines

```text
blender_import -> blender_paint -> blender_bake
               -> blender_lod
               -> blender_share
```

```json
{"tool":"blender_import","args":{"file_path":"~/Download/race-car.glb","target_size":2,"target_tris":4000}}
{"tool":"blender_paint","args":{"model_path":"~/blender-forge/race-car-20261205-120000/scene.json","material":"carbon"}}
{"tool":"blender_lod","args":{"model_path":"~/blender-forge/race-car-20261205-120000/scene.json","levels":4}}
{"tool":"blender_share","args":{"model_path":"~/blender-forge/race-car-20261205-120000/scene.json","gif":true}}
```

## Format notes and limits

- **GLB:** glTF 2.0 binary with embedded buffer 0. Node hierarchy matrices, POSITION/NORMAL/
  TEXCOORD_0, indices and `baseColorFactor`/`metallicFactor`/`roughnessFactor` are kept.
  Image textures are **not** decoded — textured materials keep their base colour factor.
  Animations, skins, cameras and non-triangle primitives are skipped (counted in the report).
- **OBJ:** `v`/`vt`/`vn`/`f` (including polygon faces and negative indices), `usemtl` groups and
  a sibling `.mtl` (`Kd`, `Ns`, `d`, `Ke`) when present.
- **STL:** binary and ASCII. Use `scale: 0.01` for millimetre models, then `target_size` if needed.
- Standalone `.gltf` with external `.bin`/images is not supported — export `.glb` instead.
- Decimation to `target_tris` rebuilds flat normals and drops UVs, like `blender_lod`.

## Troubleshooting

- Model imports tiny/huge → pass `scale` or `target_size`.
- Model lies on its side → it is probably Z-up: pass `"up_axis":"z"` (OBJ/STL only).
- Colours look washed out → the source is textured; only base colour factors are kept for GLB.
- Flat shading looks chunky → `"normals":"smooth"`. Faceted look → `"normals":"flat"`.
