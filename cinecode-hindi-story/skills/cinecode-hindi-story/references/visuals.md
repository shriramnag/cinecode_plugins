# Visuals: shot plan, photoreal assets, story.json

The look: a real, moving 3D world built from photoreal pieces — not slides, not cartoons, not grey boxes. The camera always moves. 16:9, 1920×1080, 30 fps.

## 1. Shot plan (write `SHORT/shots.md` first)
- One shot per story beat, 4–8 s each (never under 2.5 s, never over 10 s): about 12–25 shots for 1–2 minutes. Cut on sentence ends from `words.json`, so a cut never lands mid-word.
- Each shot: time range, what is on screen, camera move, transition in, the one detail that sells it (dust in a sunbeam, rain, embers, fireflies, mist).
- Vary the camera: establishing fly-in or crane-down at the start, slow push-ins for tension, orbit for reveals, low tracking shots alongside walking characters, a dive or fast dolly for shocks, a slow pull-back for the ending. Never two identical moves in a row.
- Transitions: mostly cuts; `whip` on fast jumps in time or place, `flash` on shocks and reveals, `fade` only for a big time jump and the ending. The pivot line gets the strongest visual change (new place, new light, flash).
- Light tells the story: warm golden light for the normal world, cold blue or deep night (`tint`) when it turns dark, a different palette for the reveal.

## 2. Assets (in `SHORT/assets/`)
Generate with whatever image-generation tool the session has (an image connector, or a local model). If there is none, tell the user plainly and ask them to upload photos/images, or allow a simpler look — never silently fall back to flat shapes.

Prompts (English prompts usually work best for image models):
- **Sprites** (people, animals, props, trees, plants, carts, buildings): "photorealistic <subject>, full body, <pose/action>, <Indian clothing/setting details>, soft natural light from the left, isolated on a plain pure white background, no shadow, no text, sharp edges". Then
  `python3 SKILL/scripts/cutout.py raw.png name.png` (use `--rembg` if rembg is installed and the edge is messy). Check the PNG: no white halo, nothing cut off.
- **Background layers** (a village skyline, a fort wall, a hill line, a building row): same as sprites — on white, then cutout — so they can stand at different depths.
- **Sky**: "photorealistic wide sky panorama, <time of day>, <clouds>, no ground, no text", 2:1 or wider.
- **Ground textures**: "seamless tileable top-down photo texture of <dry soil / grass / stone floor / sand / wooden planks / water>, even light, no shadows".
- Keep one consistent light direction and colour per location. The same character keeps the same face and clothes across shots — reuse the same sprite (several poses if needed: standing, walking, pointing, shocked).
- Faces and people are invented, never real, identifiable people. No logos or famous characters.
- Size: sprites 768–1536 px tall, textures 1024 px, skies 2048+ px wide. Name files plainly: `kisan_walk.png`, `kuan.png`, `sky_dusk.jpg`.

## 3. story.json (in SHORT, read by the engine)
Units are metres; y is up; the ground is y = 0; the camera looks down −z by default. Times inside a shot (`path` t, anim `at`) are seconds from the shot's start.

```json
{ "fps": 30, "duration": 94.6, "seed": 11,
  "captions": { "enabled": true, "highlight": true, "size": 76, "y": 0.84 },
  "titles": [ { "text": "सन 1842, राजस्थान", "start": 0.4, "end": 3.6, "x": 0.06, "y": 0.08, "size": 64 } ],
  "shots": [
    { "id": "s01", "start": 0, "end": 6.2,
      "in": { "type": "cut" },
      "sky": { "gradient": ["#1b2a52", "#e8a467", "#f6cf98"], "image": "assets/sky_dusk.jpg", "distance": 500, "width": 1800 },
      "fog": { "color": "#d9a676", "near": 25, "far": 160 },
      "tint": "#ffffff",
      "ground": { "texture": "assets/dry_soil.jpg", "repeat": [60, 60], "size": [400, 400] },
      "layers": [ { "image": "assets/village_row.png", "pos": [-4, 0, -45], "height": 14 } ],
      "sprites": [
        { "image": "assets/kisan_walk.png", "pos": [0, 0, 0], "height": 1.7,
          "anim": [ { "type": "walk", "amp": 0.04, "freq": 1.8 } ],
          "path": [ { "t": 0, "pos": [-2, 0, 0] }, { "t": 6, "pos": [1.5, 0, -1], "ease": "linear" } ] },
        { "image": "assets/neem_tree.png", "pos": [5, 0, -7], "height": 8, "anim": [ { "type": "sway", "deg": 1.5, "freq": 0.4 } ] }
      ],
      "particles": [ { "type": "dust", "count": 400, "area": [30, 8, 30] } ],
      "camera": { "from": { "pos": [0, 7, 24], "look": [0, 2, -10], "fov": 42 },
                  "to":   { "pos": [1.5, 1.7, 6], "look": [0, 1.3, 0], "fov": 36 }, "ease": "inOut" }
    }
  ] }
```

Fields:
- Top: `duration` = the mix length in seconds (`sound_report.json` → `seconds`). Shots must cover 0 → duration with no gaps or overlaps (each `start` = previous `end`). `grain`, `vignette`, `fade_in`, `fade_out` default on.
- `in`: `cut` | `fade` | `flash` | `whip`, with `dur` (default 0.4). Applies at the start of that shot (whip and fade also shape the end of the shot before).
- `sky`: `gradient` (2–3 colours, top → horizon → bottom) always; optional `image` on a far plane (`distance`, `width`, `x`, `y`, `rotY`).
- `fog` hides the ground edge and gives depth — use it in almost every outdoor shot; match its colour to the horizon.
- `tint`: multiplies every surface in the shot (night: `#8fa3d6`; candle light: `#ffc58a`).
- `ground`: `texture` + `repeat`, or `color`; `flow: [0.02, 0]` scrolls it (water, a moving road under a tracking shot).
- `layers`: textured planes that do NOT turn to the camera (buildings, walls, hill lines). `pos` is the bottom centre. `rotY` in degrees.
- `sprites`: cutouts standing on the ground that turn to face the camera (`"billboard": false` to stop that). `pos` bottom centre, `height` in metres (person 1.6–1.8, child 1.1, cow 1.5, tree 6–10, house 5–7). Blob shadow under each (`"shadow": false` to remove, e.g. for flying things).
  - `anim` (any number): `walk {amp,freq}`, `bob {amp,freq}`, `sway {deg,freq}` (trees, flags, lamps), `breathe {amp,freq}` (anyone standing), `pulse {amp,freq}`, `flicker {amp,freq}` (fire, lamps), `appear {at,dur}` (pop in), `vanish {at,dur}`.
  - `path`: keyframes `{t, pos, ease}` to move it; `opacity`, `tint`, `flip`.
  - Something alive is always moving a little: every standing person gets `breathe`, every tree `sway`.
- `particles`: `dust`, `embers`, `fireflies`, `rain`, `snow`, `mist`, `sparks`, with `count`, `area [x,y,z]`, `center`, `size`, `color`, `opacity`.
- `camera`: `from`/`to` (`pos`, `look`, `fov`) with `ease` (`linear`, `in`, `out`, `inOut`, `smooth`); or `path` keyframes `{t,pos,look,fov,ease}` for complex flights; `orbit {from,to}` in degrees around `look`; `shake` (0.01–0.05; impacts, fear, running); `roll` in degrees.
- `caption_y`: per-shot caption position (0.16 = top) when the lower third holds a face or key action.
- `titles`: short on-screen labels (year, place, a number) — sparing, 2–4 per video.

## 4. Depth and realism checklist (fix before the final render)
- At least three depth planes in every shot: foreground (a plant, a cart wheel, a pillar close to the camera), the subject, and the background (layers, sky). Foreground pieces sell the 3D movement.
- Feet touch the ground; no sprite floats or sinks. Big sprites far away, small sprites near — scale must match real sizes.
- The camera never passes through a sprite and never sees the edge of the ground or the back of a layer.
- No white halos on cutouts, no seams in textures, no stretched images.
- Each shot clearly shows what the voice is saying at that moment.

## 5. Preview stills
```
node SKILL/scripts/render.mjs SHORT --stills 3.1,9.4,15.0,...   # middle of every shot + every transition
```
Look at each still (Read the jpgs), fix problems, re-render the stills of the shots you changed. Then render the full video.
