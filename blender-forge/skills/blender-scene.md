---
name: Blender scene guide
description: How scene.py works: axis conversion, materials, lights, EEVEE, rendering and importing GLB.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Blender scene guide (`scene.py`)

`blender_script` / `blender_model` write a **self-contained** Python file. It does not import the
plugin, read JSON files next to it or need add-ons. The model data is embedded in the script.

## Running it

**Desktop Blender (4.x or 5.x)**

1. Open Blender.
2. Switch to the **Scripting** workspace.
3. **Open** → choose `scene.py`.
4. Press **Alt+P** (Run Script).
5. Switch to Layout, select `BF_Camera`, and press **Space** to play the animation.

**Blender for Android**

1. Copy `scene.py` somewhere the app can read, e.g. `/sdcard/Download/BlenderForge/...`.
2. Open the Scripting workspace (or the Python console) in Blender.
3. Open and run the file. If the app has no file browser, paste the script into a new text block.

The script clears the current scene (objects, orphan meshes, materials, cameras, lights, images).
Save your .blend **before** running it if the scene matters.

## What the script builds

| Object | Purpose |
| --- | --- |
| `BlenderForge_Root` | Empty parent for every mesh group |
| `BF_<material>` | One mesh object per material group, with the PBR material applied |
| `BF_Ground` | 28 × 28 m ground plane just below the model |
| `BF_LightTarget` | Empty that the area lights track |
| `BF_Key`, `BF_Fill`, `BF_Rim` | Three-point area lighting (warm/cool/warm) |
| `BF_Sun` | Soft directional sun |
| `BF_CameraTarget` | Empty the camera tracks |
| `BF_Camera` | 50 mm animated camera; orthographic for `isometric` |
| `README_BlenderForge` | Text block with model and render notes |

World background: dark blue, strength 0.45. Render: EEVEE Next (fallback EEVEE), 64 samples,
PNG output to `//blender-forge-render/frame_`.

## Coordinate conversion

The modelling core is **Y-up** (glTF convention). Blender is **Z-up**. The generator converts every
position and bounds value:

```
blender = (x, -z, y)
```

Normals are recomputed by Blender after `mesh.from_pydata`, and faces are triangles, so the result
is identical to the GLB geometry. Do not rotate the imported GLB manually; the glTF importer already
performs the axis conversion.

## Materials

Each group maps to a Principled BSDF:

- `Base Color` from the group colour;
- `Metallic` and `Roughness` from the group values;
- `Alpha` for glass, with blend mode set for EEVEE (and `surface_render_method = 'DITHERED'` on
  Blender 4.2+);
- emission on lights, screens and tail lights, using `Emission Color` (4.x/5.x) or `Emission`
  (older 4.0 builds), with `Emission Strength`.

The script is defensive: every socket write is guarded, so an unknown Blender build does not abort
the run. If a material looks flat, check the Principled BSDF socket names in that Blender version.

## Lighting and framing

The key light is placed relative to the model's bounding sphere (`S = max(size)`), so the same
script works for a 10 cm mug and a 4 m car. The camera uses the same `S`, with a Track To
constraint, so the subject stays framed throughout the move.

To relight: edit the `add_area(...)` energy/size values or the sun rotation. To change the look:
set `scene.view_settings.view_transform = 'AgX'` (default in Blender 4.x) or `'Filmic'`/`'Standard'`.

## Rendering

- **Still:** choose a frame, **Render → Render Image** (F12).
- **Animation:** **Render → Render Animation** (Ctrl+F12). Frames land in
  `//blender-forge-render/` relative to the saved .blend.
- **Transparent background:** set `scene.render.film_transparent = True`.
- **Higher quality:** raise `scene.eevee.taa_render_samples` (64 → 128/256) or switch the engine to
  `CYCLES` with a low sample count for a stylised look.
- **Resolution:** `scene.render.resolution_x/y` are set to the requested square size; change them
  for 16:9 or 9:16 output.

## Importing the GLB instead

`model.glb` is standard glTF 2.0 (Y-up, PBR metallic-roughness, uint32 indices). Use
**File → Import → glTF 2.0 (.glb)**. Materials, alpha and emissive factors come through. The GLB has
no animation; the camera animation lives only in `scene.py`, because a glTF camera would not carry
the lights, ground or render setup.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `AttributeError` on `scene.eevee` | Older/newer EEVEE API; the script wraps it, but remove that block if a fork still fails |
| Model appears rotated | You imported the GLB and also ran the script; use one or the other |
| Camera looks at nothing | Re-run the script; `BF_CameraTarget` must exist and the Track To target must be set |
| Everything is black | Check the world strength and that EEVEE has a light; in Solid view switch to Material Preview |
| Render is empty | `scene.camera` must be `BF_Camera`; the script sets it |
| Blender 4.0 emission missing | The script tries both `Emission Color` and `Emission` socket names |
| Script clears the scene | Expected; save your work before running |
