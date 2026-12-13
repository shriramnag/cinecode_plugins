---
name: anime-rain
description: Turn one sentence into an anime-style rain scene drawn entirely in code (Remotion, canvas) - rain as a 3D volume of streaks in depth layers, splash crowns, spreading rings that bend a live mirror reflection, drips from leaves and eaves, a gust shared by rain, trees and reeds, koi under the surface, lantern light on wet ground, mist, all on one camera so a slow push-in gives real depth. Use when someone asks for a rain scene, drizzle or a downpour, a pond or lake in the rain, puddles, ripples, reflections, a rainy street, garden or temple, or wants to change rain amount, wind, ripples or reflections.
---

# Anime rain (Code Frames)

Everything here is drawn by code: no AI images or video, no stock footage, no downloaded textures. Every frame is a
pure function of time (hashed, never `Math.random`), so a frame renders the same every time. Two worked scenes come
with it:
- **Rainy Forest Pond** (`engine/anime/rain/pond/pond.ts`): 20 s, a slow push-in over a forest pond, a gust at
  6-13 s, five koi, a stone lantern, a blurred branch dripping into the water. **Start every new scene from this one.**
- **Rainy Engawa** (`engine/anime/rain/cozy/`): a house veranda, eave drips, puddles, a lantern. Use it for a scene
  with buildings, roofs or wet ground instead of open water.

## Defaults
Use these unless the person's sentence says otherwise. The person can change them (or ask Claude to): every scene
after that follows the new defaults.

- time of day: overcast late afternoon, cool grey-teal light, one warm light source (a lantern)
- rain: steady medium rain (`amount: 1`), leaning about 9 degrees, one gust about 6 s in (15 degrees)
- camera: low, about 1.35 m above the ground, a slow 20 s push-in
- size: 1920 x 1080, 30 fps

## Setup (once per project)
1. **A Remotion project.** If the folder has no `remotion` in `package.json`, ask before creating one:
   `npx create-video@latest --blank` (needs Node 18+). Tested with Remotion 4.0 and React 19.
2. **Copy the engine.** Copy the bundled `engine/anime/` folder (in this plugin:
   `skills/anime-rain/engine/anime/`) to the project's `src/anime/` (it holds the rain engine and the tree engine
   the scenes use).
3. **Register the compositions.** Merge `engine/Root.example.tsx` into `src/Root.tsx` (in a blank project it can
   replace it; fix the import paths if Root lives elsewhere).
4. **Check it.** `npx remotion still RainPond-still out/pond.png --timeout=300000` must give a rainy forest pond
   with reflections. If it fails, fix that before building anything new.

The engine needs only `react` and `remotion`. Nothing is downloaded at render time. Always pass
`--timeout=300000`: each browser tab paints the scene once (20-40 s) before its first frame.

## One sentence -> one scene
1. **Read the sentence for the parts:** the place (forest pond, street, temple yard, garden, a single puddle), what
   stands in it (trees, a roof, a lantern, rocks), the weather (drizzle, downpour, gusty), anything special (koi,
   a dripping branch, a warm window). Fill the rest from the Defaults.
2. **Copy, don't start empty.** Copy `pond/pond.ts` + `PondScene.tsx` (or the engawa files) to a new folder and give
   them a new name. Register `<Name>-move` (20 s) and `<Name>-still` like the examples.
3. **Keep the engine, change the world.** Leave the camera, the rain bands, the landings, the mirror (`water()`) and
   `post` alone. Change only what is painted: the sky (`paintSky`), the far ridges (`ridge`), the flat tree rows
   (`treeRow`), the shore shape (`shoreZ`), the live trees (`FRONT`), the props and the foreground.
4. **Build in layers, far to near, each at a real depth in metres** (X right, Y up, Z away): sky, ridges, misty
   conifers, the main tree line or buildings, the water or wet ground, then reeds, rocks and the branch up close.
   The push-in then moves near layers faster than far ones by itself.
5. **Set the mood with the knobs below**, then **still first**: render one frame, look at it, fix colour, spacing and
   framing, and only then render the moving version (`npx remotion render <Name>-move out/scene.mp4 --timeout=300000
   --concurrency=4`).

## How it works
1. **One camera, real depths.** Everything has a depth in metres. Flat layers painted once are moved each frame by
   the camera (`cam.ts`: `proj`, `xf`, `setXf`), so a push-in gives every layer its own parallax.
2. **Rain is a volume, not a texture.** Drops live in depth bands (`rain.ts`): far away thousands of fine, faint
   drops that read as a grey veil; in the middle thin fast streaks; in front of the lens a few big, soft, blurred
   streaks. Each drop falls at speed `v`; the camera shutter turns it into a streak `v x shutter` long; the wind
   `air(t)` tilts it. Bands are sorted with the scene layers, so rain falls *between* the trees.
3. **Landings.** Where a drop meets water: a splash crown for 2-3 frames, then a ring that spreads and fades
   (flat ellipses far away, rounder up close: perspective). A ring emitter spreads about 200 new rings a second
   evenly over the whole pond, so the near water never looks bare.
4. **The mirror.** Every layer is drawn a second time, flipped at its own waterline (the sky about the horizon),
   darkened with a little teal (real water never reflects at full brightness), then bent by a displacement warp:
   each ring pushes the reflection outward and pulls it back in. A soft shimmer keeps it alive between drops; koi
   are drawn under the surface and their wake bends it too.
5. **Wind in one field.** One gust envelope (`gustEnv`) drives the rain lean, the trees (stiff trunks, pivoting
   branches, fluttering leaves), the reeds, the branch, falling leaves and cat's-paw wavelets on the water, rolling
   left to right.
6. **Air and light.** Haze grows with depth, low mist lies on the water, the lantern's glow is stretched into a
   golden ribbon on the water. A light warm bloom, cool grade, vignette and grain at the end; never a whole-frame
   filter that hides the drawing.

## Knobs (pond.ts unless noted)
| Knob | Low | High | What changes |
|---|---|---|---|
| `PondOpts.amount` | 0.3 drizzle | 1.6 downpour | streaks in every band, rings, splashes |
| `AIR0` + the gust in `air(t)` | 0.9 (~9 deg) | +0.6 in the gust (~15 deg) | rain lean; trees, reeds and branch follow `gustEnv` |
| `gustEnv(t)` | starts 6 s | ends ~13 s | when the gust comes and how long it lasts |
| `PondOpts.ring` / `RING.size` (rain.ts) | 0.13 small, sharp | 0.45 big, lazy | ring size |
| `RAIN.v` | 4 (soft, almost snow) | 7 (harsh) | fall speed |
| `RAIN.shutter` | 1/60 (dotted drops) | 1/12 (long lines) | streak length |
| `PondOpts.warp` | `false` (frozen mirror) | `true` | rings bending the reflection |
| `PondOpts.shimmer` / `tint` | `false` | `true` | surface life between drops / darker, teal water |
| `PondOpts.bands` | `'far'` / `'mid'` / `'near'` / `'flat'` | `'all'` | show one rain layer alone (teaching) |
| `PondOpts.view` | `{s: 1}` | `{s: 2.5, ox, oy}` | a close-up rendered natively (sharp, not a zoomed video) |
| `PondOpts.knob` | | | ramp `amount` or `ring` during a clip, e.g. drizzle to downpour in one shot |

Pass options as props: `<RainPond at={9} opts={{amount: 1.6}} />` for a still, `<RainPond t0={2} rate={0.25} />` for
native slow motion starting at 2 s.

## Lessons (avoid these)
- **Too much rain reads as noise.** Keep the near bands soft and faint (alpha <= 0.17); if it looks like a white
  scratch screen, lower the counts, not the alpha of the far veil.
- **Rings drawn bright and crisp on top hide the warp** and look drawn on. Keep `RING.alpha` around 0.6; the bending
  of the reflection is what sells water.
- **A warp you can't see is no warp:** check with `warp: false` side by side, not by eye.
- **Shimmer too fast or too strong gives saw-tooth edges** on every reflection; keep it under 1 px.
- **Strong gusts tear trees apart** if the wood is cut coarsely: the pond plants trees with fine wood slices
  (`WOOD.rows = 4`) and a lean of `T.amp = 125`. Raise the lean slowly and look at the gust peak frame.
- **A pale, ruler-straight shoreline looks fake:** keep the lip dark and thin, with uneven wet grass along it.
- **Never add random calls to a seeded paint loop** just for a colour: it reshuffles the whole layout. Use a hash.
- **Never zoom a rendered video to make a close-up** (it goes soft): render the crop with `opts.view` instead.
- **Never freeze a frame** as a still in a video: render the scene moving, even when nothing important happens.

## Change the skill itself
When the person says what every scene should have ("always a downpour", "night with a warm window"), edit the
**Defaults** above, and follow them from then on.
