# Code Frames anime rain (free Claude skill)

Describe a rainy scene in one sentence, get it drawn entirely in code: rain in depth layers, splash crowns, rings
that bend a live mirror reflection, drips, a gust that moves the rain and the trees together, koi under the surface,
lantern light on the water. From the Code Frames video "How to Make Anime Rain with Claude Code".

No AI images or video, no stock footage, no downloaded textures: every pixel comes from the code in `engine/`.

## You need
Claude Code, Node 18+ and a Remotion project (the skill offers to create one with `npx create-video@latest`).
Rendering is heavy; any recent computer works, it just takes a few minutes per clip.

## Install (Claude Code)
1. Download this repository (green **Code** button, **Download ZIP**) and unzip it.
2. Put the folder in your project at `.claude/skills/anime-rain/` (create the folders if they don't exist), so the
   file `.claude/skills/anime-rain/SKILL.md` exists.
3. Start Claude Code in that project and type one sentence, for example:
   "Use the anime-rain skill: a puddle in a forest, light rain, one stone lantern."

The first time, Claude copies `engine/anime/` into your project's `src/anime/` and registers the scenes.

## Try the examples
```
npx remotion still RainPond-still out/pond.png --timeout=300000
npx remotion still RainPond-downpour out/downpour.png --timeout=300000
npx remotion render RainPond-move out/pond.mp4 --timeout=300000 --concurrency=4
```

## Change the skill itself
Open Claude Code and say what you want every scene to have, for example
"make the skill's default rain a downpour at night". Claude edits the **Defaults** in `SKILL.md`, and every scene
after that follows.

## What's inside
- `SKILL.md`: the one-sentence-to-scene method, the knobs and the defaults
- `engine/anime/rain/`: the rain engine (camera, rain bands, splashes, rings, drips), the pond and the engawa scenes
- `engine/anime/tree/`, `engine/anime/hillside/`: the tree, wind and cloud engine the scenes use
- `engine/Root.example.tsx`: the ready-made scenes to register

Licence: MIT. Made by Code Frames (youtube.com/@codeframes).
