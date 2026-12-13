---
name: Blender files and paths guide
description: Output layout, paths, scene.json editing, cleanup and sharing.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Files, paths and scene.json

## Output layout

Every generation gets its own folder:

```
~/blender-forge/<slug>-<YYYYMMDD-HHMMSS>/
├── model.glb
├── model.obj
├── model.mtl
├── model.stl
├── scene.py
├── preview.html
├── scene.json
└── README.txt
```

and a matching phone copy:

```
/sdcard/Download/BlenderForge/<slug>/
```

`<slug>` comes from the model name, lowercased and hyphenated (`Red Sports Car` →
`red-sports-car`). The timestamp makes every run unique unless you pass `out_dir`.

## Path rules

| `out_dir` value | Result |
| --- | --- |
| `~/blender-forge/my-car` | exactly that folder |
| `/sdcard/Download/BlenderForge/my-car` | exactly that folder |
| `/storage/emulated/0/…` | treated as a phone path |
| `my-car` | `~/blender-forge/my-car` |
| omitted | `~/blender-forge/<slug>-<timestamp>` |

Parent directories are created automatically. `~/` is the AntiGem home directory
(`/data/user/0/ai.antigem/files/home`).

`export_downloads: false` skips the `/sdcard/Download` copy — useful when the user only wants the
files inside AntiGem. The phone copy is best-effort: a failure is reported as `downloads.ok: false`
and does not fail the generation.

## Reading and updating an existing scene

Pass either the folder or `scene.json` to `blender_camera`, `blender_script` or `blender_preview`:

```json
{"model_path": "~/blender-forge/red-car-20261205-112924"}
{"model_path": "~/blender-forge/red-car-20261205-112924/scene.json"}
```

`scene.json` looks like:

```json
{
  "format": "blender-forge-scene",
  "version": 1,
  "name": "Red Sports Car",
  "kind": "car",
  "style": "sports",
  "prompt": "a red sports car",
  "color": "#D62828",
  "accent": "#E87A6B",
  "scale": 1,
  "camera": "orbit",
  "duration": 6,
  "fps": 24,
  "resolution": 1080,
  "created_at": "2026-12-05 11:29:24",
  "bounds": { "min": [...], "max": [...], "size": [...], "center": [...] },
  "triangles": 2124,
  "files": { "glb": "…", "obj": "…", "…": "…" }
}
```

The geometry is regenerated deterministically from `kind`, `style`, `color`, `accent`, `scale` and
`name`; editing those fields changes the rebuilt model. Editing `camera`, `duration`, `fps` or
`resolution` changes the next `scene.py`/`preview.html`.

Do not hand-edit the file paths unless you also move the files. The tools rewrite `scene.json` after
each camera/script/preview change.

## Sharing

- The whole folder is portable. Zip it or copy it to another device.
- `preview.html` is fully self-contained; it works from a file manager, a WebView or a static host.
- `model.glb` is the best single-file asset for other apps.
- To put a model in a chat, send the folder path or the `preview.html` file path; do not paste base64.

## Cleanup

`~/blender-forge/` can accumulate one folder per generation. Before deleting anything:

1. list the folders (`chrome.antigem.listFiles` or a shell `ls`);
2. ask the user which ones to keep;
3. never delete the original Blender source zip or anything outside `~/blender-forge` and
   `/sdcard/Download/BlenderForge` without explicit permission.

`blender_selftest` writes to `~/blender-forge/_selftest` only when `write_files: true`; that folder
is always safe to remove.
