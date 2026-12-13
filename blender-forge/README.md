- **Version:** 8.0.0

An AntiGem plugin that turns a sentence into **real 3D assets** — not a description. It writes a
low-poly mesh, a Blender scene and an offline preview to disk, with a camera move already set up.

- **Plugin id:** `blender-forge`
- **Version:** 8.0.0
- **Tools:** 8 MCP tools (90 actions)
- **Skills:** 16 top-level skills + upstream reference material
- **Licence:** GPL-3.0-or-later

## Install

**From the repository (recommended)**

1. AntiGem → **Custom AntiGem Plugins** → **Repositories**.
2. Add `https://github.com/amjadlund09-gif/antigem-plugins`.
3. Open the repository and install **Blender Forge · AI 3D Model & Camera Studio**.
4. Refresh/restart AntiGem if the tools do not appear immediately.

**From a ZIP**

1. Download `blender-forge-8.0.0.zip` from the repository's **Releases** page.
2. AntiGem → **Custom AntiGem Plugins** → **Installed** → install from ZIP.
3. Enable the plugin and start a new chat.

## What it can make

| Family | Examples | Car styles |
| --- | --- | --- |
| Vehicles | car, plane, rocket | `sports`, `sedan`, `suv`, `pickup`, `race` |
| Animals | dog, cat, horse, bird | — |
| Nature | palm, cactus, rock, bush, flower | — |
| Food | burger, pizza, cake, cupcake | — |
| Furniture | sofa, bed, bookshelf, tvstand | — |
| Weapons | axe, bow, hammer, mace | — |
| Props | chair, table, mug, sword, lamp, tree, house, robot | — |
| Scenes | city, loft, text3d, ladder, bridge, tower, boat, train | — |
| Buildings | parametric house via `blender_building` (roof/window/door styles) | — |
| Characters | stylised human (realistic/cartoon/chibi) | — |
| Primitives | cube, sphere, torus, abstract sculpture | — |

Prompt colour parsing understands names (`red`, `navy`, `gold`, `teal`…) and hex (`#7C3AED`).
`scale` sets the size in metres. Each model is deterministic, so the same scene can be rebuilt at
any time.

## What's new in 8.0.0

**Progressive MCP tool gateway — 8 exposed tools, 90 actions, 16 skills.**

All 90 tools used to be exposed at once (~315 KB, roughly 79k tokens). v8 exposes six category hubs
plus `blender_tools` and `blender_call`:

- `blender_core`, `blender_studio`, `blender_game`, `blender_print`, `blender_scene`,
  `blender_anime_studio` — each accepts `{ tool: "<action>", ...params }`.
- `blender_tools` — categories → actions → full schema, or free-text search.
- `blender_call` — legacy compatibility: `blender_call({ tool: "blender_model", args: {...} })`.

The public manifest is now **9.8 KB (~2.5k tokens)**, about 97% smaller. Every legacy tool name,
generation path and skill still works; detailed schemas live inside the worker and are loaded only
when requested. See the root [README](../README.md#v8-tool-architecture) and
[docs/tool-gateway.md](../docs/tool-gateway.md).

## What's new in 7.1.2

Metadata fix: the plugin card was showing the old v6.0.0 description ending "85 MCP tools,
14 skills". It now reports **90 MCP tools, 16 skills**, and `manifest.json` syncs its description
from `plugin.json` on every build. No tool, skill or engine changes.

## What's new in 7.1.1

The upstream **anime-scenes** bundle is now complete: the original Code Frames `SKILL.md` ships
inside `skills/anime-scenes/`, next to the 22 engine and sub-skill files already bundled. All were
verified byte-identical to the attached `codeframes-anime-scenes-main.zip`. No MCP tool or
skill-count changes — **90 tools, 16 skills**.

## What's new in 7.1.0

Blender Forge 7.1.0 bundles the Code Frames anime-rain skill on top of the 7.0.0 anime, lighting and
environment update. Every feature below writes real files — no mock-ups.

- **Anime rain skill** (`anime-rain`): rain as a 3D volume of streaks in depth layers, splash crowns,
  spreading rings that bend a live mirror reflection, drips from leaves and eaves, koi under the surface,
  lantern light on wet ground, mist, and one gust shared by rain, trees and reeds. Two ready scenes
  (forest pond, engawa) plus the full Remotion engine and rain/wind/ring/warp knobs.

- **Anime 3D pack** (`blender_anime`): low-poly anime trees in 15 species (sakura, pine, cedar,
  birch, maple, oak, willow, palm, bamboo, cypress, poplar, acacia, baobab, dead, bonsai), plus
  grass, bushes, clouds, poles, fences, groves and mixed packs. Four season palettes, spring
  blossoms, snow, inverted-hull outlines, toon bands, wind metadata and a `wind.py` that rebuilds
  the cel materials, outline and looping wind keyframes in Blender.
- **Live Blender Bridge 2.0** (`blender_bridge`): an installable Blender 4.2+ add-on that watches
  `~/blender-forge/.forge-bridge/queue` every two seconds, auto-imports GLBs, frames them, adds
  camera/sun/ground, optionally applies toon materials, renders a PNG and writes
  `status/<id>.json`. `action:"send"` queues a model; `action:"status"` reads the result.
- **Toon & Outline Studio** (`blender_toon`): six presets (`anime`, `ghibli`, `shonen`,
  `cyberpunk`, `pastel`, `manga`) with 2–8 cel bands, inverted-hull outlines, anime sky gradients,
  speed lines, bloom, ink edges and rim light. Writes `model-toon.glb`, `render-toon.png`,
  `toon.py` and `toon.json`.
- **Multi-view Photo → 3D** (`blender_photogram`): front, optional side and optional back PNGs
  build an asymmetric visual hull. Silhouette hole filling, tiny-island cleanup, a front/back
  texture atlas, auto-scale from `target_height_m`, decimating quality presets
  (`draft`/`fast`/`standard`/`high`/`ultra`) and PNG-only guards that reject JPG with a clear error.
- **Asset Library 2.0** (`blender_library`): a persistent registry at
  `~/blender-forge/.forge-library/index.json` with mesh-hash duplicate detection, tags,
  favourites, collections, notes, search, stats, remix/variants, removal and a portable library
  ZIP. Every generated model is auto-registered best-effort.
- **Environment Scatter** (`blender_scatter`): one call builds a complete environment — terrain
  bands, scattered trees/grass/bushes/rocks, a winding path, fence, pond, background hills,
  clouds and fireflies — in nine biomes (`meadow`, `forest`, `autumn`, `winter`, `desert`,
  `tropical`, `night`, `mountain`, `cherry`). Writes GLB, preview render, top-down map,
  `scatter.py` and `scatter.json`.
- **90 MCP tools**, **51 model families** and **16 skills**.

## Previous releases

- **v7.1.2** (2026-12-09) — fixed the plugin-card description to report the current 90/16 counts.
  **90 MCP tools.**
- **v7.1.1** (2026-12-08) — completed the Code Frames anime-scenes bundle with the original
  upstream `SKILL.md`. **90 MCP tools.**
- **v7.1.0** (2026-12-08) — bundled the Code Frames anime-rain skill with its full Remotion
  engine. **90 MCP tools.**
- **v7.0.0** (2026-12-08) — anime and environment update: anime 3D pack, Live Blender Bridge 2.0,
  Toon & Outline Studio, multi-view Photo 3D, Asset Library 2.0 and Environment Scatter.
  **90 MCP tools.**
- **v6.0.0** — rigging, scanning, directing and finishing update plus the Blender 5.0 engine
  update: auto-rig, material scanner, Scene Director 2.0, Game Export 2.0, photo-to-3D, 3D Print
  Pro, destruction bake, shot sequencer, bridge add-on, Model Doctor 2.0, smooth subdivision,
  symmetry/mirror, boolean CSG, terrain pro, SVG-to-3D, lithophane, parametric buildings and five
  model families. **85 MCP tools.**
- **v4.0.0** — next-gen studio expansion: parametric architecture, procedural kits, character and
  vehicle labs, motion clips, material FX, mesh checks, print and craft kits, levels, panel and recipe
  tools, plus six model families. **68 MCP tools.**
- **v3.0.0** — 50-item studio pack: 24 model families, world builder, papercraft, print checks, mesh
  repair, passports, accessibility, prompts, history/remix, 3D text, render queue and USD/USDZ/
  Minecraft/3MF/AVI export. **57 MCP tools.**
- Full notes: [CHANGELOG.md](../CHANGELOG.md).

## Tools

| Tool | Purpose |
| --- | --- |
| `blender_model` | Generate the model and all files. **Start here.** `smooth:true` = smooth shading, `smart_smooth:true` = angle-based smart smooth. |
| `blender_camera` | Change the camera move on an existing scene, or build a new model with a move. |
| `blender_script` | Write only the Blender Python scene. |
| `blender_preview` | Write only the offline WebGL viewer. |
| `blender_render` | Render PNG stills (6 views) and a 360° turntable GIF on the CPU. |
| `blender_animation` | Add a keyframe clip (spin, hover, walk, drive…) — animated GLB, `animation.json`, keyed `scene.py`, playing preview. |
| `blender_paint` | Apply 17 procedural PBR presets and per-part colours; preserves existing animation. |
| `blender_batch` | Build up to 30 models with numbered folders, `pack.json`, `pack.html` and `contact-sheet.png`. |
| `blender_lod` | Build game-ready LODs (`model-lod0..3.glb`), `collision.glb` and a fixed pivot. |
| `blender_bake` | Bake Material Lab patterns into PBR PNG maps and a textured GLB with `TEXCOORD_0`. |
| `blender_share` | Render a hero card with a scannable QR, optional GIF, `share.html` and a WhatsApp-friendly ZIP. |
| `blender_prompt` | Parse Hinglish/Hindi prompts and return a ready-to-use `blender_model` call. |
| `blender_import` | Load a GLB/OBJ/STL file, weld/rescale/decimate it and fix the pivot. |
| `blender_game_ready` | One call: generate/import → paint → bake → LOD + collision → share ZIP. |
| `blender_platform` | Apply a Unity/Godot/Unreal/Three.js profile and run the game-ready pipeline. |
| `blender_blueprint` | Orthographic SVG technical drawing with dimensions. |
| `blender_exploded` | Exploded view with a hero render. |
| `blender_random` | Seeded random model dice roll. |
| `blender_transfer` | Copy materials between scenes. |
| `blender_variants` | Auto colour/preset variations with contact sheet. |
| `blender_sprite` | Sprite-sheet PNG atlas. |
| `blender_texture` | Standalone procedural PBR texture maps. |
| `blender_hero` | Smart best-angle hero shot. |
| `blender_cutaway` | Plane-clipped cutaway section view. |
| `blender_array` | Mirror/flip or grid of copies. |
| `blender_brand` | Branded render with name/tagline bar. |
| `blender_measure` | Human + ruler scale reference render. |
| `blender_qr3d` | Extruded 3D QR plaque. |
| `blender_storyboard` | Labelled camera-view sheet. |
| `blender_sticker` | Transparent sticker pack. |
| `blender_terrain` | Heightmap/biome terrain mesh. |
| `blender_relief` | Photo bas-relief plaque. |
| `blender_assembly` | Assembly animation GIF. |
| `blender_timelapse` | Day-cycle timelapse GIF. |
| `blender_lod_demo` | LOD demo GIF with labels. |
| `blender_composite` | Photo composite render. |
| `blender_panorama` | 360° panorama PNG. |
| `blender_wave` | Waveform sculpture. |
| `blender_snowglobe` | Snow globe scene. |
| `blender_compare` | Before/after card. |
| `blender_estimate` | Filament estimator. |
| `blender_marker` | AR marker card. |
| `blender_diorama` | Diorama base model. |
| `blender_world` | Themed world with roads, buildings, trees, rocks, walkable preview + collision. |
| `blender_papercraft` | Printable A4 cut-and-fold net with numbered tabs. |
| `blender_printcheck` | Printability report, 3MF, split parts and bed layout. |
| `blender_meshdoctor` | Repairs welds, holes, duplicate/degenerate faces and normals. |
| `blender_passport` | A4 spec sheet with hero render, palette, stats and QR. |
| `blender_prompts` | Prompt gallery + deterministic daily challenge. |
| `blender_history` | List/search past models and remix them. |
| `blender_accessibility` | WCAG contrast + colour-blindness simulation. |
| `blender_text3d` | Extruded 3D lettering. |
| `blender_queue` | Render up to 9 prompts with a contact sheet. |
| `blender_rig` | Auto-rig humanoid/quadruped/generic bones, skin weights and skeletal clips in a skinned GLB. |
| `blender_materialscan` | Photo to seamless PBR maps, Blender material, MTL, swatch page and textured preview. |
| `blender_director` | Scene Director 2.0: multi-object room layout with individual assets, lights and cameras. |
| `blender_gameexport` | Game Export 2.0: Unity/Godot/Unreal packages, LODs, collision and sockets. |
| `blender_photogram` | Photo-to-3D silhouette statue with optional side profile and photo texture. |
| `blender_printpro` | Hollowing, drain holes, supports, tolerance/hinge coupons, colour split and bed packing. |
| `blender_destroy` | Shatter, slice, bullet holes or drop with capped shards, physics bake JSON/script/GIF. |
| `blender_sequencer` | Multi-shot camera sequence with titles, PNG frames, GIF/AVI and storyboard. |
| `blender_addon` | Generate an installable Blender 4.2+ bridge add-on ZIP with a Forge sidebar panel. |
| `blender_retopo` | Model Doctor 2.0: repair, decimate/remesh, UV unwrap, texture bake and report. |
| `blender_anime` | Anime 3D pack: 15 tree species, four seasons, grass/bushes/clouds/poles/fences, outlines, wind keyframes and an anime render. |
| `blender_bridge` | Live Bridge 2.0: watched Blender add-on queue with auto-import, toon pass, render status, `send` and `status` actions. |
| `blender_toon` | Toon & Outline Studio: six presets, 2–8 cel bands, hull outlines, anime skies, speed lines, bloom and `toon.py`. |
| `blender_library` | Asset Library 2.0: persistent registry with tags, favourites, collections, duplicate detection, remix, stats and portable ZIP packs. |
| `blender_scatter` | Environment Scatter: terrain, trees, grass, rocks, path, fence, pond, hills and clouds in nine biomes. |
| `blender_architecture` | Parametric buildings/interiors/stairs/fences. Actions: building, interior, stairs, fence. |
| `blender_procedural` | Boolean cutters, ropes/chains, gears, kitbash snaps, caves. Actions: boolean, rope, gear, kitbash, cave. |
| `blender_character` | Poses, expressions, wardrobe and creature parts. |
| `blender_vehicle` | Vehicle conversion and damage states. |
| `blender_motion` | Procedural walk/run/idle/wave/jump/drop clips. |
| `blender_materialfx` | Material blends, decals, vertex AO, procedural skies, volumetric light, lens FX. |
| `blender_meshcheck` | UV and glTF structural checks. |
| `blender_printx` | Resin, orientation, snap-fit, functional, lithophane, stamp and mold kits. |
| `blender_level` | Navmesh plus collision, dungeon/race track generator. |
| `blender_panel` | Interactive parameter panel (panel.html). |
| `blender_recipe` | Pipeline recipe runner. |
| `blender_sceneComposer` | Combine multiple models into one scene. |
| `blender_android` | Build/package/install/debug commands for the Blender for Android port. |
| `blender_catalog` | List model families, car styles, camera presets, render views, animation and material presets. |
| `blender_selftest` | Check the exporters, renderer, animation, materials and batch helpers with a built-in test car. |

### Example calls

```json
{"tool":"blender_model","args":{"prompt":"a red sports car","camera":"turntable"}}
{"tool":"blender_model","args":{"prompt":"a red sports car","smooth":true}}
{"tool":"blender_model","args":{"prompt":"a red sports car","smart_smooth":true,"smooth_angle":40}}
{"tool":"blender_model","args":{"prompt":"a low-poly pine tree","camera":"crane","resolution":1440}}
{"tool":"blender_model","args":{"prompt":"a friendly blue robot","camera":"orbit","duration":8}}
{"tool":"blender_render","args":{"prompt":"a red sports car","view":"all","format":"both"}}
{"tool":"blender_animation","args":{"prompt":"a red sports car","animation":"spin","duration":4}}
{"tool":"blender_paint","args":{"model_path":"~/blender-forge/red-car-20261205-112924","material":"gold","parts":{"wheels":"black"}}}
{"tool":"blender_batch","args":{"prompts":["a red sports car","a friendly blue robot","a pine tree"],"name":"pack"}}
{"tool":"blender_lod","args":{"prompt":"a red sports car","levels":4,"target_tris":600}}
{"tool":"blender_bake","args":{"prompt":"a wooden chair","material":"wood","size":1024}}
{"tool":"blender_share","args":{"prompt":"a low-poly cottage","render":true,"gif":true,"qr":true}}
{"tool":"blender_game_ready","args":{"prompt":"a red sports car","material":"carbon","size":1024,"levels":4,"target_tris":600}}
{"tool":"blender_platform","args":{"platform":"unreal","prompt":"a low-poly cottage","material":"wood"}}
{"tool":"blender_blueprint","args":{"prompt":"a red sports car"}}
{"tool":"blender_random","args":{"seed":42}}
{"tool":"blender_measure","args":{"prompt":"a low-poly cottage"}}
{"tool":"blender_terrain","args":{"seed":7,"resolution":64}}
{"tool":"blender_qr3d","args":{"text":"https://example.com/car"}}
{"tool":"blender_diorama","args":{"prompt":"a low-poly cottage"}}
{"tool":"blender_estimate","args":{"model_path":".../scene.json","material":"pla"}}
{"tool":"blender_cutaway","args":{"model_path":".../scene.json","axis":"x","at":0.5}}
{"tool":"blender_import","args":{"file_path":"~/Download/my-car.glb","target_tris":2000,"pivot":"feet"}}
{"tool":"blender_prompt","args":{"prompt":"ek laal gaadi banao"}}
{"tool":"blender_camera","args":{"model_path":"~/blender-forge/red-car-20261205-112924","camera":"dolly"}}
{"tool":"blender_android","args":{"task":"repackage","config":"full"}}
{"tool":"blender_world","args":{"theme":"fantasy","size":12,"buildings":2,"trees":4}}
{"tool":"blender_papercraft","args":{"model_path":"~/blender-forge/cottage-.../scene.json","parts":3}}
{"tool":"blender_printcheck","args":{"model_path":"~/blender-forge/car-.../scene.json","target_height_mm":100,"three_mf":true}}
{"tool":"blender_meshdoctor","args":{"model_path":"~/blender-forge/broken-.../scene.json"}}
{"tool":"blender_passport","args":{"model_path":"~/blender-forge/car-.../scene.json","width":900}}
{"tool":"blender_prompts","args":{"mode":"daily"}}
{"tool":"blender_history","args":{"action":"search","query":"car"}}
{"tool":"blender_accessibility","args":{"model_path":"~/blender-forge/car-.../scene.json"}}
{"tool":"blender_text3d","args":{"text":"FORGE","size":0.2,"depth":0.2}}
{"tool":"blender_queue","args":{"prompts":["a red car","a blue robot","a pine tree"]}}
{"tool":"blender_model","args":{"prompt":"a scary haunted cottage","mood":"scary","shade_bands":4,"fake_ao":true}}
{"tool":"blender_model","args":{"prompt":"a low-poly dog","format":"usdz"}}
{"tool":"blender_rig","args":{"prompt":"a friendly blue robot","clips":"idle,walk,run,wave"}}
{"tool":"blender_materialscan","args":{"file_path":"/sdcard/Pictures/brick.png","tile_size":512}}
{"tool":"blender_director","args":{"prompt":"cozy living room with sofa, table, lamp and plant"}}
{"tool":"blender_gameexport","args":{"prompt":"a low-poly cottage","engine":"all","pivot":"feet"}}
{"tool":"blender_photogram","args":{"file_path":"/sdcard/Pictures/statue.png","resolution":64}}
{"tool":"blender_printpro","args":{"prompt":"a low-poly dragon","wall_mm":1.6,"clearance_mm":0.25}}
{"tool":"blender_destroy","args":{"prompt":"a stone tower","mode":"shatter","fragments":14}}
{"tool":"blender_sequencer","args":{"prompt":"a red sports car","shots":[{"view":"hero","title":"INTRO"},{"view":"top","title":"LAYOUT"}]}}
{"tool":"blender_addon","args":{"prompt":"a low-poly cottage","include_model":true}}
{"tool":"blender_retopo","args":{"model_path":"~/blender-forge/broken-statue","target_tris":3000}}
```

`blender_share` also writes `qr.png` and prints a scannable QR badge on `card.png`. Pass `qr_text`
to encode a URL, or `qr: false` to skip it.

## Files

Default folder: `~/blender-forge/<slug>-<timestamp>/`, with a phone copy in
`/sdcard/Download/BlenderForge/<slug>/`.

| File | Use |
| --- | --- |
| `model.glb` | glTF 2.0 binary — Blender, Godot, Unity, Three.js, any viewer |
| `model.obj` + `model.mtl` | Universal mesh and materials |
| `model.stl` | Binary STL for 3D printing |
| `model.usda` / `model.usdz` | USD text and 64-byte-aligned USDZ package |
| `model.3mf` | Slicer-ready 3MF package |
| `model-minecraft.json` + `MINECRAFT.txt` | Minecraft Java block model and notes |
| `turntable.avi` | Uncompressed BI_RGB video |
| `spin.html` / `ar.html` | 360° spin page and AR model-viewer page |
| `scene.py` | Blender 4.x/5.x: mesh, materials, lights, ground, animated camera |
| `preview.html` | Offline WebGL viewer with 9 camera presets and model animation, no CDN or network |
| `animation.json` | Keyframe times, translations, rotations and scale for the animated model |
| `model-lod0..3.glb` | Game-ready LOD ladder; `collision.glb` is the matching collision hull |
| `model-baked.glb` + `textures/` | Baked basecolor, normal and ORM maps with `TEXCOORD_0` |
| `share.html`, `card.png`, `qr.png`, `*-share.zip` | Share bundle with a scannable QR for chat apps |
| `model-rigged.glb` + `rig.json` + `rig.py` | Skinned character with bones, weights and `BF_*` clips |
| `albedo.png`, `normal.png`, `roughness.png`, `ao.png`, `height.png`, `orm.png` | Seamless PBR material scanned from a photo |
| `director.json` + `assets/*.glb` + `layout-top.png` | Multi-object room layout, per-item assets and lighting/camera plan |
| `unity/`, `godot/`, `unreal/`, `lods/`, `collision/` | Engine-ready game export with LODs and collision |
| `model-textured.glb` + `photo3d.json` | Photo-to-3D statue with the source photo as texture |
| `model-hollow.stl`, `supports.stl`, `tolerance-test.stl`, `hinge-test.stl`, `bed-layout.3mf` | Print-pro hollowing, supports, coupons and bed packing |
| `fragments/*.glb` + `physics-bake.json` + `physics-bake.gif` | Shattered pieces, rigid-body bake and simulation preview |
| `frames/` + `sequence.gif` + `storyboard.png` + `shotlist.json` | Multi-shot sequence with titles and video |
| `blender_forge_bridge.zip` | Installable Blender 4.2+ bridge add-on |
| `REPORT.md` + `retopo.json` + baked maps | Model Doctor 2.0 before/after report and PBR bake |
| `scene.json` | Prompt, colours, scale, camera, materials, animation and paths for regeneration |
| `README.txt` | Human-readable summary and open instructions |

## Camera presets

`orbit` · `turntable` · `dolly` · `crane` · `flythrough` · `tracking` · `static` (hero 3/4) ·
`top` · `isometric`

`duration` (1–60 s), `fps` (12–60) and `resolution` (360–4096) control the Blender animation and
render setup. The preview plays the same moves in real time.

## Skills included

- `blender-forge` — main workflow and tool map
- `blender-modeling` — prompt patterns, car styles, scale, materials, extending the library
- `blender-cameras` — choosing and tuning camera moves
- `blender-studio-tools` — animation presets, Material Lab presets and per-part colours, batch packs
- `blender-v4-studio` — v4 pack: architecture, procedural kits, character/vehicle labs, motion clips, material FX, mesh check, print/craft, level, panel and recipe tools
- `blender-v6-studio` — v6 pack: auto-rig, material scanner, director 2.0, game export 2.0, photo 3D, print pro, destruction, sequencer, bridge add-on and model doctor 2.0
- `blender-game-tools` — LODs, collision meshes, texture baking, share bundles and Hinglish prompts
- `blender-import-tools` — GLB/OBJ/STL import, welding, rescaling, decimation and pivot fixes
- `blender-pack-tools` — blueprint, exploded, render styles, festive packs, dice, transfer, variants, sprites, textures, hero shots
- `blender-scene` — `scene.py` internals, axis conversion, rendering, troubleshooting
- `blender-android` — build, package, deploy and crash-debug the Blender for Android port
- `3d-model-animation` — low-poly, GLB, engine and animation conventions
- `blender-files-and-paths` — output layout, `scene.json`, sharing and cleanup
- `anime-scenes` — code-drawn anime landscapes in Remotion: 15 tree species, grass, bushes, clouds, poles/fences and layered wind (engine + 5 sub-guides bundled)
- `anime-rain` — code-drawn anime rain in Remotion: depth-layered rain, splash rings, mirror reflections, koi, lantern light and a shared gust (engine + two worked scenes bundled)
- `reference/` — the upstream Blender for Android guides (GPL, attribution inside)

## Requirements

- AntiGem with plugin support (`manifest_version: 3`).
- Permissions: `storage`, `antigemFiles` (write generated files).
- No network access is used. Everything is generated on the phone.
- Blender is optional: the GLB/OBJ/STL work in any 3D app, and `scene.py` needs Blender 4.x/5.x to
  run. The preview needs only a WebGL-capable browser/WebView.

## Development

The plugin is built from small source files:

```
src/00-util.js       constants, colours, prompt parsing
src/10-geometry.js   mesh helpers and Scene
src/20-models.js     model family builders
src/25-materials.js  Material Lab presets and per-part colours
src/26-lod.js        LOD decimation, collision hulls, pivot fixes
src/27-animation.js  animation presets and keyframe sampler
src/28-batch.js      contact sheet and pack gallery
src/29-share.js      ZIP writer, share card, gallery and text
src/33-qr.js         dependency-free QR encoder for share cards
src/34-import.js     GLB/OBJ/STL import, weld, optimize and decimate
src/30-export.js     GLB / OBJ / STL, UVs and embedded textures
src/31-bake.js       procedural atlas, normal/ORM maps, PNG bake
src/32-prompt.js     Hinglish/Hindi prompt engine
src/35-blender.js    Blender Python generation
src/36-platform.js   Unity/Godot/Unreal/Three.js presets
src/37-pack10.js     Ten-Pack tools (blueprint, dice, transfer, …)
src/38-pack5.js      cutaway, mirror/array, brand kit, scale reference
src/39-deca.js       Deca Pack: recipes, QR3D, terrain, relief, GIFs
src/40-deca2.js      Deca 2: composite, panorama, wave, globe, compare, estimate, marker, diorama
src/40-preview.js    offline WebGL viewer (walk mode included)
src/41-pack50.js     v3 model families, geometry passes, mood, text/world/sub-animation builders
src/42-pack50b.js    v3 exporters (USD/USDZ/3MF/Minecraft/AVI), print/mesh/passport/accessibility/prompts/history/queue tools
src/46-v5-core.js    v5 helpers (subdivision, mirror, CSG, terrain, SVG, lithophane, building)
src/47-v5-kinds.js   v5 model kinds (ladder, bridge, tower, boat, train)
src/48-v5-geom.js    v5 geometry tools and parametric building
src/49-v6-core.js    v6 shared helpers (transforms, primitives, UV unwrap, quaternions, rigged GLB)
src/49a-v6-rig.js    auto-rig, skin weights and skeletal clips
src/49b-v6-materialscan.js  photo-to-PBR material scanner
src/49c-v6-director.js      Scene Director 2.0
src/49d-v6-gameexport.js    Game Export 2.0 (Unity/Godot/Unreal)
src/49e-v6-photogram.js     photo-to-3D silhouette statue
src/49f-v6-printpro.js      3D Print Pro (hollow, supports, coupons, bed)
src/49g-v6-destroy.js       destruction and physics bake
src/49h-v6-sequencer.js     shot sequencer
src/49i-v6-addon.js         Blender bridge add-on generator
src/49j-v6-retopo.js        Model Doctor 2.0 retopo/texture bake
src/4z-v5-dispatch.js v5/v6 tool dispatch table
tools-v5.js          v5 MCP schemas
tools-v6.js          v6 MCP schemas
src/50-tools.js      tool handlers, file output, Android knowledge base
src/90-entry.js      MCP listener
build.js             concatenates src/*.js -> worker.js (node build.js)
test/test.js         exporter and tool tests
test/v14.js          animation, material and batch tests
test/v15.js          LOD, bake, QR, share and Hinglish tests
test/v16.js          import, weld, optimize and preserve-mesh tests
test/v17.js          one-click game-ready pack tests
test/v18.js          platform preset tests
test/v19.js          Ten-Pack (v2.0) tests for all ten updates
test/v20.js          Pack 2.1 tests (composer 2.0, cutaway, array, brand, measure)
test/v21.js          smooth shading tests
test/v22.js          PBR renderer tests
test/v23.js          Graphics Pack tests
test/v24.js          Deca Pack tests
test/v25.js          Deca Pack 2 tests
test/v26.js          smart smooth tests
test/v27.js          v3.0.0 pack tests (kinds, passes, exporters, 10 new tools)
test/v28.js          v4.0.0 pack tests (architecture, procedural, character, vehicle, motion, material FX, mesh check, print, level, panel, recipe)
test/v29.js          v6.0.0 tests (subdivide, symmetry, boolean, terrain pro, SVG3D, lithophane, building, new kinds)
test/v6.js           v6.0.0 tests (rig, material scan, director, game export, photo 3D, print pro, destroy, sequencer, add-on, retopo)
test/v7.js           v7.x tests (anime pack, bridge 2.0, toon studio, multi-view photo 3D, library 2.0, environment scatter, anime-rain engine)
test/render.js       CPU rasterizer for visual checks
```

```bash
node build.js
node --check worker.js
node test/test.js
node test/render.js
```

## Privacy

The plugin does not make network requests and does not collect telemetry. It reads only the paths
you pass to it and writes only under `~/blender-forge` and `/sdcard/Download/BlenderForge` unless
you give an explicit `out_dir`.

## Credits and licence

- **Blender for Android** port by **Wanderson M. Pimenta**, continuing **Simfeo**'s alpha port.
  Source guides are bundled under `skills/blender-forge/reference/` with attribution.
- **Blender** © Blender Foundation, GPL-3.0-or-later — <https://www.blender.org>.
- The `3d-model-animation` guide is adapted from the user's own OpenCode skill collection.
- The `anime-scenes` and `anime-rain` skills and engines are from **Code Frames** (<https://www.youtube.com/@codeframes>), MIT licensed.
- Blender Forge is an independent project, not affiliated with or endorsed by the Blender
  Foundation.

Licensed under the **GNU General Public License v3.0 or later**. See `LICENSE`.
