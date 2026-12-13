# Captions (Devanagari, 16:9)

Built by the engine from `SHORT/captions.json` (made by `align_words.py`). Nothing to type by hand.

- Text always comes from the approved script, so spelling, matras, nukta and punctuation are exactly right. Only the timing comes from the voice.
- 2 to 4 words per caption (up to 26 characters), a break after "।" "," "?" "!" and after any pause longer than 0.35 s. A single last word of a clause joins the caption before it instead of standing alone.
- Font Baloo 2 ExtraBold (bundled, SIL OFL), 76 px at 1080 high, white fill, solid black outline about 11 px, no box. The browser shapes the Devanagari, so conjuncts and matras render correctly.
- The word being spoken is highlighted in warm yellow (#ffd23f) — one word at a time. Turn off with `"captions": {"highlight": false}` in story.json.
- Position: centred, caption centre at 84 % from the top (lower third). Per shot `"caption_y": 0.16` moves captions to the top when a face or the key action sits low in that shot.
- Pop-in over 4 frames: scale 0.8 → 1.08 → 1.03 → 1.0.
- Captions off: `"captions": {"enabled": false}`.

Checks: `node SKILL/scripts/render.mjs SHORT --check-captions` must report ok (no caption wider than 86 % of the frame, none after the end). In the preview stills, captions never cover a face or the key object. If a caption is too wide, lower `--max-chars` (for example 22) and run align_words.py again.
