---
name: Blender studio tools guide
description: Animation presets, Material Lab presets, per-part colours, batch packs and combining tools.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Studio tools: Animation, Material Lab and Batch packs

These three tools extend a model after (or instead of) `blender_model`. All of them rewrite the
same folder, keep `scene.json` current and stay fully offline.

## blender_animation

Adds a real keyframe clip to a model. The clip lives in three places at once:

- `model.glb` — a glTF animation named `BF_<preset>` on the root node;
- `scene.py` — keyframes on the `BlenderForge_AnimRoot` empty; press **Space** to play;
- `preview.html` — the WebGL viewer plays the clip live;
- `animation.json` — raw keys (`t`, translation, rotation in radians, scale) for custom engines.

Input: `model_path` (folder or `scene.json`) **or** `prompt`/`kind`. Optional: `animation`
(default `spin`), `duration` 1–60 s, `fps` 12–60, `amplitude` 0.1–3, `loop`, plus the usual
`camera`, `out_dir`, `format`, `preview`, `blender_python`, `export_downloads`.

| Preset | Motion | Best for |
| --- | --- | --- |
| `spin` | One clean 360° turn around Y | turntables, product hero shots |
| `hover` | Gentle vertical float | drones, rockets, magic props |
| `bob` | Soft up-and-down bounce | toys, pickups, floating objects |
| `pulse` | Breathing scale | crystals, UI props, pickups |
| `tumble` | Slow two-axis rotation | dice, cubes, abstract sculptures |
| `sway` | Side-to-side rock | trees, signs, hanging props |
| `drive` | Suspension bounce + body roll | cars, trucks, bikes |
| `walk` | Body bob + hip sway | robots, characters (add leg rigging in Blender for a full walk) |
| `float` | Hover + lazy full turn | drones, spaceships, showcase props |
| `pop` | One-shot scale-in with overshoot | reveal shots, game pickups |
| `idle` | Soft breathing loop | characters, creatures |
| `run` | Faster body bob + forward lean | characters, creatures |
| `wave` | Side-to-side greeting motion | characters, mascots |
| `jump` | Crouch, leap, land | game characters, toys |
| `drop` | Fall from above and settle | product reveals, physics props |
| `none` | Removes the clip | resetting a scene |

Aliases: `rotate`/`turntable`/`360` → `spin`; `bounce` → `bob`; `breathing` → `idle`;
`swing`/`rock` → `sway`; `driving` → `drive`; `walking` → `walk`; `running`/`sprint` → `run`;
`waving`/`hello` → `wave`; `jumping`/`hop` → `jump`; `falling`/`gravity` → `drop`;
`reveal`/`pop-in` → `pop`; `off`/`static` → `none`.

The main clip animates the root. For independent part motion use `sub_animations`:

```json
{"tool":"blender_animation","args":{"model_path":".../scene.json","animation":"spin","sub_animations":{"wheel":"spin","flag":"wave","button":"pulse"}}}
```

Sub-animations are written to `animation.json`, `scene.py` (as `BF_Sub_*` actions) and
`scene.json`, so they survive camera/paint/render passes.

## blender_paint

Applies a procedural PBR preset and per-part colours. Works on an existing scene or a new prompt.
Existing animations are preserved.

Input: `model_path` or `prompt`/`kind`, plus `material` (preset id), `color` (main colour),
`accent_color`, and `parts`.

| Preset | Look | Procedural nodes in `scene.py` |
| --- | --- | --- |
| `original` | Keep the generated palette | — |
| `wood` | Warm timber grain | Wave texture + colour ramp + bump |
| `marble` | Pale stone with veins | Noise + colour ramp + subtle bump |
| `rust` | Weathered orange iron | Noise + colour ramp + bump |
| `chrome` | Mirror polish | — (metallic 1, roughness 0.05) |
| `gold` | Warm polished gold | — |
| `copper` | Brushed reddish metal | — |
| `carbon` | Dark woven composite | Checker texture |
| `glass` | Transparent panels | Transmission 0.92, IOR 1.45 |
| `ceramic` | Glossy porcelain | — |
| `rubber` | Matte industrial rubber | — |
| `neon` | Emissive body + accent | — (emission strength set) |
| `holographic` | Iridescent rainbow metal | Layer Weight + 6-stop ramp |
| `ice` | Frosted translucent blue | Noise ramp + transmission |
| `lava` | Cracked rock with glowing seams | Noise ramp + emission + bump |
| `concrete` | Rough mottled cast concrete | Noise + colour ramp + bump |
| `obsidian` | Dark glossy volcanic glass | — |

Aliases: `wooden`/`timber` → `wood`; `stone` → `marble`; `silver`/`mirror` → `chrome`;
`bronze` → `copper`; `carbon-fiber` → `carbon`; `transparent` → `glass`; `porcelain` → `ceramic`;
`matte` → `rubber`; `glow`/`emissive` → `neon`; `holo`/`iridescent` → `holographic`;
`frosted` → `ice`; `magma`/`volcanic` → `lava`; `cement` → `concrete`.

`parts` accepts an object or a compact string:

```json
{"body": "red", "wheels": "black", "windows": "#88CCFF", "rims": "gold"}
```

```text
body:red, wheels:black, windows:#88CCFF
```

Part aliases: `body`/`paint`/`shell`, `accent`/`trim`, `wheels`/`tires`/`tyres`,
`rims`/`rim`, `windows`/`windshield`/`glass`, `lights`/`headlights`, `taillights`/`tail`,
`roof`, `leaves`/`foliage`, `trunk`/`wood`, `handle`, `screen`/`display`,
`fabric`/`seat`/`cushion`, `skin`, `metal`, `ceramic`, `gold`, `dark`.
Unknown parts are returned in `material.unresolved` instead of failing.

The GLB/OBJ/MTL carry PBR factors and per-part colours. Procedural textures exist only in the
Blender scene — glTF has no standard procedural node format.

## blender_batch

Builds 1–30 models in one call and packages them as an asset pack.

Input: `prompts` as an array of strings/objects or a newline-separated string, plus `name`,
`out_dir`, and defaults (`material`, `animation`, `camera`, `format`, `duration`, `fps`,
`resolution`, `background`, `render_thumbnails`, `thumb_width`, `thumb_height`, `gif`, `gif_size`,
`gif_frames`, `gif_fps`, `preview`, `blender_python`, `export_downloads`).

Each item may override `prompt`, `kind`, `style`, `color`, `accent_color`, `scale`, `name`,
`camera`, `material`, `animation`, `parts`, `duration`, `fps`, `resolution`, `format`, `preview`,
`blender_python`. Failed items do not abort the pack; they are listed in `errors` and `pack.json`.

Pack layout:

```text
<out_dir>/
  01-red-sports-car/
    model.glb  model.obj  model.mtl  model.stl
    scene.py  preview.html  scene.json  README.txt  thumb.png
  02-friendly-blue-robot/…
  contact-sheet.png     single shareable grid of all thumbnails
  pack.json             machine-readable manifest (items, files, errors, totals)
  pack.html             portable labelled gallery with embedded thumbnails
```

`pack.html` is fully self-contained: thumbnails are embedded as base64, links are relative, and it
works from a ZIP or a phone folder. `export_downloads: true` copies the whole pack to
`/sdcard/Download/BlenderForge/<pack-name>/`.

Thumbnails use the same CPU renderer as `blender_render` (hero view, studio background, shadow).
Set `render_thumbnails: false` for speed; `gif: true` adds a 360° turntable GIF per item.

## Combining the tools

1. `blender_model` → base model and camera.
2. `blender_paint` with `model_path` → material and per-part colours; animation survives.
3. `blender_animation` with `model_path` → clip; materials survive.
4. `blender_render` → PNG stills and turntable GIF of the final look.
5. `blender_batch` → many models at once with a gallery.

Every step rewrites `scene.json`, so any later tool can pick up the latest state from the folder.
