---
name: 3D model and animation guide
description: Low-poly modelling conventions and GLB/Three.js/bpy animation guidance.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# 3D model and animation conventions

This is the bundled general modelling guide, adapted for Blender Forge. Use it when the task goes
beyond picking a family — custom geometry, game-ready conventions, animation or engine import.

## Coordinate system and units

- Core, GLB and OBJ: **Y-up, right-handed, metres**. Base sits at `y = 0`.
- Blender: **Z-up**. `scene.py` converts `(x, y, z) → (x, -z, y)`.
- Godot/Unity: import the GLB as-is; do not rotate.
- Three.js: Y-up matches; add `OrbitControls` and a ground plane if needed.

## Low-poly style

- Flat shading: split vertices per face, or `flatShading: true` in Three.js. The exporter already
  stores one normal per vertex per face, so the faceted look survives.
- 200–5,000 triangles per prop; 2,000–8,000 for a hero vehicle. Blender Forge families range from
  12 (cube) to ~2,200 (car).
- Vibrant, harmonious palette; roughness 0.7–0.9 for stylised surfaces, 0.1–0.3 for metal/chrome.
- Keep silhouettes readable: wheels, roofs, handles, limbs should read as separate shapes.
- Use emissive materials sparingly for lights, screens and magic effects.

## Geometry helpers

The core exposes:

| Helper | Use |
| --- | --- |
| `scene.box(mat, center, size, rot?)` | chassis, crates, limbs, furniture |
| `scene.cylinder(mat, center, r, h, axis, segments, opts?)` | wheels, trunks, mugs, columns, cones (`radiusTop: 0`) |
| `scene.sphere(mat, center, r, seg, rings, opts?)` | heads, foliage, domes; `radiusY` for ellipsoids |
| `scene.torus(mat, center, R, r, majorSeg, minorSeg, axis)` | rims, handles, rings |
| `scene.loft(mat, sections)` | car bodies, hulls, tapered forms |
| `scene.gable(mat, center, w, d, h, rot?)` | roofs, wedges |

`faceOut` orients faces away from a supplied interior point, so boxes and lofts keep outward normals.
For custom polygons, call `triFlat`/`quadFlat` with an explicit outward normal.

## Hierarchy and pivots

Blender Forge groups by **material**, which is ideal for GLB (one primitive per material) but not
for rigging. For animated characters or mechanical parts:

1. Model each moving part in its own mesh/object.
2. Put the object origin at the joint (shoulder, hip, wheel axle, door hinge).
3. Parent the part to a pivot empty at that joint.
4. Animate the pivot, not the mesh vertices.

The generated `scene.py` already parents every material group to `BlenderForge_Root`; use that root
for a turntable spin.

## Animation

For glTF/Three.js:

- Prefer keyframe rotation/position tracks (`VectorKeyframeTrack`, `QuaternionKeyframeTrack`).
- Sample at 24/30/60 fps; keep loops seamless (first and last keys equal, last frame one step before
  the duplicate).
- Idle: subtle breathing (2–4 s), wheel spin, antenna sway.
- Walk/run: opposite arm/leg phase; contact poses every ~0.4 s.
- Camera: orbit is the safest product move; dolly/crane add drama; fly-through needs a clear path.

Blender Forge writes camera animation only. To animate the model, add keyframes to `BF_Root` or to
child objects in `scene.py`:

```python
import math
n = scene.frame_end
for f in range(1, n + 1, max(1, n // 24)):
    t = (f - 1) / max(1, n - 1)
    root.rotation_euler[2] = t * math.tau
    root.keyframe_insert(data_path="rotation_euler", index=2, frame=f)
```

## Export checklist

- [ ] `.glb` opens in Blender or a glTF viewer with correct materials.
- [ ] `.obj` + `.mtl` import with the same colours (no missing texture warnings).
- [ ] `.stl` is watertight enough for the slicer; check normals.
- [ ] Triangle count appropriate for the target (mobile < 5k per prop).
- [ ] Bounds sensible in metres; base at 0.
- [ ] Node/object names are clean ASCII (`BF_paint`, `BF_glass`, `BlenderForge_Root`).
- [ ] `scene.py` runs without errors in Blender 4.x/5.x and the camera moves.
- [ ] `preview.html` opens offline and all presets animate.

## Engine notes

**Godot 4** — drag `model.glb` into the scene; set `Import → Meshes → Generate LODs` off for
low-poly. Use `MeshInstance3D` and a `Camera3D`; for the packaged camera move, recreate it with an
`AnimationPlayer` or import `scene.py` into Blender and export a `.glb` with animation.

**Unity** — glTF needs a free importer (UnityGLTF or glTFast). Scale is already metres.

**Three.js** — `GLTFLoader.load('model.glb', …)`, `flatShading` is baked into the normals. Use
`OrbitControls`, an HDR-free 3-light rig, and `renderer.outputColorSpace = THREE.SRGBColorSpace`.

**3D printing** — use `model.stl`; scale in the slicer if needed. Thin glass and emissive parts are
separate shells and may need supports; the body is closed.

## Credits

Adapted from the `3d-model-animation` guide, expanded with Blender Forge's conventions. Blender is a
trademark of the Blender Foundation; this plugin is not affiliated with it.
