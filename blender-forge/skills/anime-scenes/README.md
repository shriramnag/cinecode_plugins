# Anime scenes — bundled detail files

This folder holds the engine and sub-skill guides for the `anime-scenes` skill
([`../anime-scenes.md`](../anime-scenes.md)). The entry point is that skill file; open these
detail files with `get_skill_file` using paths relative to this folder.

## What is here

- `SKILL.md` — the original upstream Code Frames guide, kept verbatim; the plugin entry point is
  [`../anime-scenes.md`](../anime-scenes.md).
- `anime-trees/`, `anime-grass/`, `anime-bushes/`, `anime-clouds/`, `anime-poles/` — one guide
  per part of the scene.
- `engine/anime/` — the drawing and layered-wind code (TypeScript; needs only `react` and
  `remotion`).
- `engine/Root.example.tsx` — ready-made Remotion compositions to register.

## Use it in a project

1. Copy `engine/anime/` to the project's `src/anime/`.
2. Merge `engine/Root.example.tsx` into `src/Root.tsx` (fix import paths if `Root.tsx` lives
   elsewhere).
3. Render a still first: `npx remotion still Hillside-still out/hillside.png`.

## Source and licence

Bundled from the free **Code Frames** "anime scenes" Claude skill
(<https://www.youtube.com/@codeframes>), MIT License. The full licence text is in
[`LICENSE`](LICENSE). No AI images, stock footage or downloaded textures are used; every pixel is
drawn by the code in `engine/`.
