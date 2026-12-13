---
name: Blender modeling guide
description: Prompt patterns, styles, colours, scale, material palette, quality checks and extending the model library.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Modelling guide

Blender Forge builds meshes procedurally: real vertices, flat-shaded triangles and PBR materials.
Nothing is downloaded and no Blender install is required to produce the GLB/OBJ/STL.

## 1. Parse the request before calling

| The user says | Use |
| --- | --- |
| "make me a car", "gaadi banao" | `kind: "car"` (or omit; auto detects) |
| "red sports car" | prompt carries the colour and style |
| "SUV", "pickup", "sedan", "race car" | prompt or `style` |
| "wooden chair", "oak table" | `kind` + `color: "wood"` if the prompt is ambiguous |
| "a low-poly pine tree" | `kind: "tree"`, prompt contains `pine` |
| "a mug", "coffee cup" | `kind: "mug"` |
| "a rocket", "spaceship" | `kind: "rocket"` |
| "a character", "person" | `kind: "human"` |
| "a simple cube / sphere / torus" | matching primitive kind |
| an object not in the library | `kind: "abstract"`, or extend `20-models.js` (see §7) |

Pass `name` when the user gave a product or character name; otherwise the tool names the model from
colour + style + kind (for example `Red Sports Car`).

## 2. Colours

The prompt is scanned for CSS-style names and hex codes. Precedence:

1. `color` argument (name or `#RRGGBB`),
2. colour found in the prompt,
3. the kind's default.

`accent_color` sets the secondary material (stripes, trim, cushions, fins). If omitted it is a
lightened version of the main colour. Useful names: `red`, `crimson`, `orange`, `amber`, `gold`,
`yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `sky`, `blue`, `navy`, `indigo`, `purple`,
`violet`, `pink`, `rose`, `brown`, `tan`, `beige`, `ivory`, `white`, `silver`, `gray`, `charcoal`,
`black`, `wood`, `bronze`, `copper`.

Prompt examples that parse cleanly:

- `a matte black sports car with red accents` → black paint, red accent (the word `red` after
  `accents` still sets the accent only if passed explicitly; otherwise it becomes paint — pass
  `accent_color` to be precise).
- `a sky blue robot` → `#38BDF8`.
- `a #7C3AED low-poly torus` → exact hex.

## 3. Car styles

| Style | Shape cues | Use when |
| --- | --- | --- |
| `sports` (default) | low roof, wide stance, rear spoiler, hood vents | "sports car", "coupe", "supercar" |
| `sedan` | taller roof, longer cabin, small boot lip | "sedan", "family car", "taxi" |
| `suv` | high ride, roof rails, upright glasshouse | "SUV", "jeep", "crossover", "off-road" |
| `pickup` | open cargo bed, raised rear | "pickup", "truck", "ute" |
| `race` | low wing, centre stripe, side stripes | "race car", "GT", "rally", "formula" |

The car is about 4.3 m long, 2.2 m wide and 1.4–1.7 m tall depending on style. Wheels, rims,
spokes, brake discs, lights, grille, mirrors, exhausts and plates are separate material groups so
they survive GLB export cleanly.

## 4. Scale and units

- The engine works in metres, Y-up, base at `y = 0`.
- `scale` multiplies the whole model (0.05–100). A 10 cm mug: `scale: 0.15` on a 0.9 m mug is too
  small; the mug is already 0.9 m tall, so use `0.12` for a 11 cm mug.
- Bounds are returned in `model.bounds` (`min`, `max`, `size`, `center`). Use them to place the
  model in a larger scene or to size a camera.
- glTF is Y-up by definition. `scene.py` converts to Blender's Z-up (`x, -z, y`); do not pre-rotate
  the GLB.

## 5. Materials

The palette is deliberately small and game-ready:

`paint`, `accent`, `dark`, `rubber`, `rim`, `chrome`, `glass`, `light`, `tail`, `wood`, `woodDark`,
`leaf`, `leafDark`, `skin`, `fabric`, `ceramic`, `metal`, `gold`, `roof`, `wall`, `coffee`, `screen`.

Each group becomes one glTF material with base colour, metallic, roughness, alpha and optional
emissive strength. Glass is alpha-blended; lights and screens are emissive. The Blender generator
maps these to Principled BSDF inputs (including Blender 4.x/5.x emission socket names).

## 6. Quality checks

Before reporting a model:

1. `model.triangles > 0` and `model.vertices > 0`.
2. The returned `size_m` is sensible for the object (a chair ~0.6 × 0.9 × 0.6 m, a house ~2.5 ×
   2.7 × 2.1 m, a car ~4.3 × 1.4 × 2.2 m).
3. `model.groups` ≥ 1; multi-material objects normally have 3–10.
4. The listed files exist in `files`; `preview_html` and `blender_python` are present unless the
   user turned them off.
5. If the numbers look wrong, call `blender_selftest` — it catches exporter regressions.

Visual check: open `preview.html` (orbit/dolly/top presets). In Blender, open `scene.py`, press
**Alt+P**, then **Space**.

## 7. Extending the library

Source layout (development copy):

- `src/10-geometry.js` — Mesh/Scene, boxes, cylinders, spheres, tori, lofts, gables, disks.
- `src/20-models.js` — one builder per family plus `buildModel`.
- `src/30-export.js` — GLB, OBJ/MTL, STL.
- `src/35-blender.js` — Blender Python generation.
- `src/40-preview.js` — offline viewer.
- `src/50-tools.js` — tool handlers and file output.
- `build.py` concatenates `src/*.js` into `worker.js`.

To add a family:

1. Add the id to `MODEL_KINDS` and `DEFAULT_COLORS` in `00-util.js`.
2. Add a keyword rule in `detectKind` only when the word is unambiguous.
3. Write `buildX(scene, spec)` using `s.box`, `s.cylinder`, `s.sphere`, `s.torus`, `s.loft`,
   `s.gable`.
4. Add the case in `buildModel` and a label/example in `toolCatalog`.
5. Run `python3 build.py && node test/test.js`, then generate a demo and open the preview.

Keep pivots at the object base, keep normals outward (the helpers do this), and prefer separate
material groups over textures. No textures are embedded, so the files stay tiny and load anywhere.

## Smooth shading (`smooth:true`)

Procedural models are triangle soups with flat normals — fast and tiny, but faceted.

```json
{"tool":"blender_model","args":{"prompt":"a red sports car","smooth":true}}
```

With `smooth:true`, generation welds duplicate vertices (precision 4) and rebuilds
area-weighted smooth normals. Silhouette and triangle count stay essentially the same
(a few degenerate triangles are dropped). The flag is stored as `smooth:true` in
`scene.json`, so `blender_paint`, `blender_render`, `blender_bake`, `blender_lod` and
`blender_share` rebuild the smooth version automatically.

Trade-offs: sharp edges (cube corners, car creases) become soft-shaded too — use
`smooth:false` (default) for the crisp low-poly look, and smooth for hero/product models.
For imported files, `smooth:true` is an alias for `normals:"smooth"` in the import
optimizer. After smoothing, `blender_lod` can still decimate the mesh for games.

## PBR rendering (v2.3.0)

CPU renders (`blender_render`, share cards, batch thumbs, hero shots) and the WebGL
preview now share one physically-based shading model:

- Linear albedo (sRGB^2.2), F0 = mix(0.04, albedo, metallic)
- GGX/Trowbridge-Reitz distribution + Schlick-GGX geometry + Schlick Fresnel
  for the two directional lights (Cook-Torrance)
- Hemisphere ambient for diffuse, plus procedural gradient-sky environment
  reflections (Fresnel-weighted, roughness-blurred) — chrome/glass/metal reflect
  the sky instead of flat grey
- Emissive unchanged (albedo × emissive × 1.6, gamma LUT output)

Metallic/roughness come from each material group (Material Lab presets, paints,
imports). Roughness near 0 gives tight highlights; near 1 spreads them out.
The GLB/OBJ files are unchanged — they always carried metallic/roughness factors;
only the renderers now honour them properly.

### Smart smooth (`smart_smooth:true`, v2.7.0)

```json
{"tool":"blender_model","args":{"prompt":"a red sports car","smart_smooth":true,"smooth_angle":40}}
```

Angle-based smoothing: faces are unioned across shared edges only when the
dihedral angle is at most `smooth_angle` degrees (default 35), and vertices on
sharp edges are split so those edges stay flat. Curves (sphere, car body bends,
cylinders) shade smooth; panel edges and cube corners stay crisp. Stored as
`smart_smooth:<degrees>` in `scene.json` and preserved by paint/render/bake/LOD/share.
Precedence: `smart_smooth`/`smooth_angle` beats plain `smooth:true` when both are set.
