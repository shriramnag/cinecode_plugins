---
name: Blender camera guide
description: Choosing and tuning camera moves, preview controls, animation and render settings.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Camera and motion guide

Every model can be delivered with a moving camera. The same preset drives three outputs:

- `preview.html` — real-time WebGL playback with preset buttons;
- `scene.py` — keyframed Blender camera and target, ready to render;
- the tool result — `camera`, `camera_label`, `duration_seconds`, `fps`, `resolution`.

## Presets

| Id | Label | Motion | Best for |
| --- | --- | --- | --- |
| `orbit` | Orbit 360 | Camera circles the model once at a gentle height | default product turntable |
| `turntable` | Turntable | Camera fixed; the model spins on a virtual turntable | cars, props, hero shots |
| `dolly` | Dolly | Push in from wide to close-up and back | revealing detail, drama |
| `crane` | Crane | Rise from a low hero angle to an elevated view | houses, vehicles, characters |
| `flythrough` | Fly-through | Glide past the model from front to back | architecture, long props |
| `tracking` | Tracking | Slide sideways while keeping the subject framed | cars, product rows |
| `static` | Hero 3/4 | Still three-quarter view, 50 mm lens | clean stills, thumbnails |
| `top` | Top-down | Overhead view | cars, floor plans, layouts |
| `isometric` | Isometric | Orthographic 3/4 view | game-style presentation |

Aliases accepted by `normalizeCamera`: `360`, `orbit360`, `circle`, `turn`, `rotate`, `zoom`,
`push_in`, `dolly_in`, `rise`, `jib`, `boom`, `fly`, `flyby`, `track`, `pan`, `side`, `hero`,
`still`, `3/4`, `three_quarter`, `top_down`, `overhead`, `bird`, `iso`, `ortho`, `orthographic`.

Choosing:
- vehicle hero shot → `turntable` or `orbit`;
- "show me the whole thing" → `isometric` or `crane`;
- "make it cinematic" → `dolly` (push-in) or `flythrough`;
- "top view / blueprint" → `top`;
- a still image/thumbnail → `static`;
- "camera should move around it" → `orbit`.

## Timing

| Parameter | Range | Default | Meaning |
| --- | --- | --- | --- |
| `duration` | 1–60 s | 6 | one complete move (or one full turn for turntable) |
| `fps` | 12–60 | 24 | Blender scene frame rate; frame_end = duration × fps |
| `resolution` | 360–4096 px | 1080 | square render resolution in Blender |

At 24 fps and 6 s the Blender scene is 144 frames. `orbit` and `dolly` use Bezier easing; the
`flythrough` and `tracking` moves use linear interpolation so they do not slow down at the ends.
`static`, `top` and `isometric` set the camera once and do not keyframe it.

## Preview controls (`preview.html`)

- Drag to orbit; pinch or mouse wheel to zoom; the model stays centred.
- The bottom dock lists all nine presets; tapping one restarts its animation.
- **Auto camera** toggles between the preset motion and free orbit. Dragging automatically turns
  auto off.
- **Reset view** returns to Orbit 360.
- The viewer is a single HTML file: no CDN, no network, no external textures. It can be opened from
  the Downloads folder or inside a WebView.
- If WebGL is unavailable, the page shows a fallback explaining how to open `model.glb` or
  `scene.py` instead.

## Changing the camera later

```json
{"tool": "blender_camera", "args": {
  "model_path": "~/blender-forge/red-car-20261205-112924/scene.json",
  "camera": "crane",
  "duration": 8,
  "fps": 30,
  "resolution": 1440
}}
```

The tool rebuilds the geometry from `scene.json`, rewrites `scene.py` and `preview.html`, updates
`scene.json` and copies the changed files to `/sdcard/Download/BlenderForge/<slug>/`. The GLB/OBJ/STL
are left untouched because the camera does not change the mesh.

To keep the new move in a separate folder, pass `out_dir`. Otherwise pass the original folder (or
its `scene.json`) so the existing files are updated in place.

## Blender camera internals

`scene.py` creates:

- `BF_Camera` (50 mm, 36 mm sensor) with a **Track To** constraint aimed at `BF_CameraTarget`;
- an empty target that is keyframed with the camera so the framing stays locked;
- `BF_Root` parenting all mesh objects (used by `turntable` to spin the model);
- `BF_Key`, `BF_Fill`, `BF_Rim` area lights, `BF_Sun`, a world background and a ground plane;
- EEVEE (`BLENDER_EEVEE_NEXT`, falling back to `BLENDER_EEVEE`) with 64 TAA samples;
- output `//blender-forge-render/frame_` as PNG at the chosen resolution.

Play the timeline with **Space**. **Render → Render Animation** writes the PNG sequence. For a
single still, go to a chosen frame and **Render → Render Image**.

## Custom moves

For anything the presets do not cover, generate `scene.py` first and then edit `camera_path(t)`.
It receives `t` in 0..1 and returns `(camera_location, target_location)` in Blender coordinates
(Z-up). The keyframe loop samples it at up to 25 evenly spaced frames; raise that count for very
fast moves. Keep the target near the model centre and the camera outside the bounding sphere.
