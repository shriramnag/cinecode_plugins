---
name: Blender pack tools guide
description: Blueprint, exploded view, dice, material transfer, variants, sprite sheets, texture packs and hero shots.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Ten-Pack v2.0: blueprint, exploded, styles, festive, dice and more

Ten extra updates. Most accept the usual sources: a `prompt`/`kind`, an existing
`model_path` (folder or `scene.json`), or a `file_path` (.glb/.obj/.stl).

## 1. Blueprint export — `blender_blueprint`

Orthographic front/side/top technical drawing as SVG, with metre dimensions.

```json
{"tool":"blender_blueprint","args":{"prompt":"a red sports car"}}
```

Writes `blueprint.svg` (coloured edges, dimension labels), `blueprint.json` and
`README-BLUEPRINT.txt`. Open the SVG in any browser/vector editor; hidden lines are shown.

## 2. Exploded view — `blender_exploded`

Moves each material group along its centroid direction so the model looks taken apart.

```json
{"tool":"blender_exploded","args":{"model_path":"~/blender-forge/red-car-20261205-112924","factor":0.5}}
```

Writes the normal export set (exploded geometry preserved in `scene.json`), `render.png`,
`exploded.json` (per-part offsets) and `README-EXPLODED.txt`. `factor` 0–1.5, default 0.35.

## 3. Render styles — `blender_render` + `render_style`

```json
{"tool":"blender_render","args":{"prompt":"a friendly robot","render_style":"clay","format":"png"}}
{"tool":"blender_render","args":{"model_path":".../scene.json","render_style":"wireframe"}}
```

Styles: `normal`, `clay` (matte grey), `wireframe` (bright edges over a dark hologram base),
`xray` (translucent), `hologram` (glowing cyan). The GIF in wireframe mode uses the dark base
without the edge overlay.

## 4. Festive packs — `blender_batch` + `festival`

```json
{"tool":"blender_batch","args":{"festival":"diwali"}}
{"tool":"blender_batch","args":{"festival":"christmas","name":"xmas-props"}}
```

Ready-made themed packs: `diwali`, `holi`, `christmas`, `eid` (5 items each with themed
colours/materials), built by the normal batch machinery. Unknown festival names error out.

## 5. Random dice — `blender_random`

```json
{"tool":"blender_random","args":{"seed":42}}
{"tool":"blender_random","args":{"game_ready":true,"material":"carbon"}}
```

Rolls kind, car style, colour, camera and animation. `seed` reproduces the exact roll.
Writes `dice.json` + `README-DICE.txt`; with `game_ready:true` it runs the full pipeline.
Pass `kind`/`color`/`camera`/`animation` to pin individual dice.

## 6. Material transfer — `blender_transfer`

```json
{"tool":"blender_transfer","args":{"model_path":"~/blender-forge/red-cube-.../scene.json","from_model_path":"~/blender-forge/gold-car-.../scene.json"}}
```

Copies colour/metallic/roughness/emissive/alpha/procedural pattern per material group
(matched by name, or `match:"index"`), rewrites the target files, and reports
matched/unmatched groups. Use `fields` to copy only some attributes.

## 7. Auto variants — `blender_variants`

```json
{"tool":"blender_variants","args":{"prompt":"a friendly robot","count":6,"seed":7}}
```

Generates seeded preset/colour variations of one model; every variant gets its own folder
(GLB by default) with `thumb.png`, plus `contact-sheet.png`, `variants.html` and
`variants.json`. Tune with `presets`, `colors`, `parts`, `count` (2–12).

## 8. Sprite sheets — `blender_sprite`

```json
{"tool":"blender_sprite","args":{"model_path":".../scene.json","mode":"views"}}
{"tool":"blender_sprite","args":{"prompt":"a red car","mode":"turntable","frames":24,"frame_size":256}}
```

`views` mode uses the six standard angles; `turntable` spins the model frame by frame.
Writes `sprite-sheet.png` plus `sprites.json` (grid, frame size, fps, views).

## 9. Texture pack — `blender_texture`

```json
{"tool":"blender_texture","args":{"material":"marble","size":1024}}
```

Bakes standalone PBR maps (`textures/basecolor.png`, `normal.png`, `orm.png`) for a
procedural pattern — wood, marble, rust, carbon, holo, ice, lava, concrete — plus a textured
plane `model-baked.glb`. With `model_path`/`prompt` it bakes that model's textures instead.
Perfect seamless tiling is not guaranteed for every preset.

## 10. Smart hero shot — `blender_hero`

```json
{"tool":"blender_hero","args":{"prompt":"a red sports car"}}
```

Renders all views, scores silhouette coverage against the background, saves the winner as
`hero.png` (others as `render-<view>.png`) with scores in `hero.json`. Tune with `width`,
`height`, `views`, `background`, `shadow`, `ss`.

## Suggested combos

```text
blender_random (seed)      -> surprise model ideas
blender_variants           -> pick a favourite look
blender_transfer           -> copy the look to another model
blender_texture            -> standalone maps for your own project
blender_blueprint/-exploded-> docs and presentation shots
blender_hero               -> best thumbnail for the share bundle
```

## Pack 2.1 extras (v2.1.0)

### Scene Composer 2.0 — `blender_sceneComposer`

Auto-layouts up to 8 objects from a multi-object prompt, an explicit `objects` array
(each item may have `prompt`/`kind`/`model_path`/`file_path`, `position`, `rotation`,
`scale`), or a single scene/prompt.

```json
{"tool":"blender_sceneComposer","args":{"prompt":"a red car and a blue robot and a pine tree","layout":"grid"}}
{"tool":"blender_sceneComposer","args":{"objects":[{"prompt":"a red car","position":[0,0]},{"prompt":"a blue robot","position":[3,0]}],"layout":"manual"}}
```

Layouts: `auto` (row under 4 objects, grid from 4), `row`, `grid`, `circle`, `manual`.
`gap` (metres, default 0.4) and `ground` (drop bases to Y=0) apply to auto layouts.
Writes the normal export set, `render.png`, `layout.json` and `README-SCENE.txt`.
Rotation accepts degrees (number, around Y) or euler radians `[x,y,z]`.

### Cutaway view — `blender_cutaway`

```json
{"tool":"blender_cutaway","args":{"model_path":".../scene.json","axis":"x","at":0.5}}
```

Clips triangles on one side of a plane (`axis` x/y/z, `at` 0–1 fraction or `at_m` metres,
`keep` positive/negative). Writes the export set, `render.png`, `cutaway.json` and
`README-CUTAWAY.txt`. The cut face is open presentation geometry (no cap).

### Mirror & array — `blender_array`

```json
{"tool":"blender_array","args":{"prompt":"a red cube","mode":"mirror","axis":"x"}}
{"tool":"blender_array","args":{"prompt":"a red cube","mode":"array","cols":3,"rows":2,"gap":0.5}}
```

`mirror` adds a mirrored copy across the centre (or `at_m`) plane, `flip` keeps only the
mirror, `array` builds a centred cols×rows grid. Writes `array.json`, `render.png` and
`README-ARRAY.txt`.

### Brand kit — `blender_brand`

```json
{"tool":"blender_brand","args":{"prompt":"a red sports car","brand_name":"My Garage","tagline":"Est 2026"}}
```

Renders a hero still and burns a dark bottom bar with accent stripe plus name/tagline
(Latin A–Z/0–9 pixel font) into `branded.png`. Options: `color` accent, `bar`,
`bar_height`, `render_style`, `width`/`height`/`background`.

### Scale reference — `blender_measure`

```json
{"tool":"blender_measure","args":{"prompt":"a low-poly cottage"}}
```

Places the model (grounded) next to a grey 1.87 m human silhouette and a yellow ruler
with 0.5 m ticks. Writes `model-reference.glb`, `render.png`, `scale.json`
(model size in metres and in humans) and `README-SCALE.txt`.

## Graphics Pack v2.4 (remaining graphics updates)

The other nine graphics updates from the v2.3 wishlist, on top of the PBR renderer:

- **Soft shadows** (default): three-layer falloff contact shadow under every CPU render.
- **Bloom** (default on stills): bright/emissive areas glow. Disable with `bloom:false`.
- **Colour grades**: `grade` on `blender_render`/`blender_share`/`blender_hero`/`blender_brand`
  and inside `blender_game_ready` — `filmic` (default, ACES-style curve), `vivid`,
  `cinematic`, `pastel`, `noir`, `normal` (off).
- **Environment in Blender scenes**: `scene.py` world is now a gradient sky
  (`BF_SkyRamp` nodes: ground → horizon → zenith) so chrome/glass reflect a sky.
- **Edge wear & grunge in bakes**: `wear` (0–1, default 0.55) lightens triangle edges,
  darkens dirt in low areas and adds scratch highlights into basecolor + ORM roughness.
  Padding now bleeds the pattern to cell edges instead of flat colour seams.
- **Clearcoat**: `clearcoat` (0–1 or true) on paint/bake/import/game-ready sets a glossy
  coat on body materials — GLB `KHR_materials_clearcoat` + Blender Principled coat.
- **Depth of field**: `dof:true` (+ `dof_strength`) blurs by depth in CPU stills.
- **Fog**: `fog:true` or `fog_density:0.05` mixes pixels toward the background haze colour.
- **4K bakes**: `size:4096` (and `texture_size`) now allowed everywhere sizes are accepted.

PBR shading itself landed in v2.3.0 (GGX + Fresnel + env reflections, CPU + preview).

## Deca Pack v2.5 (ten more updates)

### Style recipes — `recipe` on game-ready / paint / render

```json
{"tool":"blender_game_ready","args":{"prompt":"a red sports car","recipe":"showroom"}}
{"tool":"blender_paint","args":{"model_path":".../scene.json","recipe":"rusty"}}
{"tool":"blender_render","args":{"model_path":".../scene.json","recipe":"cyberpunk"}}
```

Recipes: `showroom` (chrome + clearcoat + filmic), `rusty` (rust + heavy wear + cinematic),
`toy` (clearcoat + vivid), `cyberpunk` (neon + strong bloom + light fog), `matte`
(matte + pastel). Explicit arguments always win over recipe defaults. The effective recipe
is recorded in `game-ready.json`.

### Weather FX — `weather` on render/share/hero/brand/game-ready

`weather:"rain"|"snow"|"dust"` with `weather_seed` (reproducible) and `weather_amount`.
Applied over stills (and turntable frames with per-frame seeds).

### 3D QR plaque — `blender_qr3d`

Extrudes a QR code (`text`/`qr_text`/`url`, ~100 bytes) as real modules on a base plate:
GLB/OBJ/STL + top-view `render.png` (scan-check) + 2D `qr.png` + `qr3d.json`.
Tune with `cell` (module size m) and `thickness`.

### Storyboard — `blender_storyboard`

All camera views on one labelled sheet (`storyboard.png`, pixel-font labels + title header)
plus `storyboard.json`. Tune `views`, `cols`, `width`/`height`, `title`.

### Sticker pack — `blender_sticker`

Transparent-background renders with a white outline (`outline_radius`, `outline_color`),
one PNG per requested view plus `sticker.json` — ready for WhatsApp/Telegram sticker makers.

### Heightmap terrain — `blender_terrain`

PNG/PGM heightmap (decoded in-worker, incl. DEFLATE) or seeded procedural noise →
biome-coloured mesh (sand/grass/rock/snow, rock on steep slopes). Tune `resolution`,
`terrain_size`, `height_m`, `seed`.

### Bas-relief — `blender_relief`

PNG photo/heightmap → relief plaque mesh (height = luminance), single-colour material.
Tune `resolution`, `width_m`, `height_m`/`thickness`, `color`.

### Animation GIFs — `blender_assembly`, `blender_timelapse`, `blender_lod_demo`

- `blender_assembly {frames}`: exploded factor ping-pongs 1→0→1.
- `blender_timelapse {frames}`: key light orbits a full day cycle (`light_angle` per frame).
- `blender_lod_demo {levels}`: LOD levels ping-pong with burnt-in "LOD0 2124 TRIS" labels.

All three write a GIF plus a JSON manifest (frames/factors/levels).

## Deca Pack 2 (v2.6.0)

- **Photo composite** (`blender_composite`): PNG photo + transparent model render
  (ground shadow included) blended at `x`/`y`; PNG photos only.
- **Ink outline + pixel art** (render opts): `ink:true` Sobel edge darkening,
  `pixelate:N` chunky pixel-art downsample — on render/share/hero/brand/game-ready.
- **360° panorama** (`blender_panorama`): turntable centre strips stitched into a
  seamless cylindrical panorama PNG.
- **Waveform sculpture** (`blender_wave`): WAV (PCM/float) RMS envelope extruded as
  colour-banded bars on a base plate — GLB/STL to print.
- **Snow globe** (`blender_snowglobe`): model inside a glass sphere with seeded
  snowflakes on a wooden base.
- **Compare card** (`blender_compare`): `left`/`right` specs rendered side by side
  with labels + divider.
- **Filament estimator** (`blender_estimate`): mesh volume → grams, metres, time, cost
  (material presets pla/abs/petg/tpu/resin, infill, price).
- **AR marker card** (`blender_marker`): printable A4-ratio card with finder corners,
  model render, QR payload and scan instructions.
- **Diorama base** (`blender_diorama`): model grounded on a soil/grass disc with rocks
  and mini pine trees.
