# Music and sound effects (synthesised in code for this story)

Do this only after the shot timing is LOCKED. Any later timing change means making the sound again. No sample libraries, no downloaded audio.

## sound.json (in `SHORT/audio/`)
```json
{ "seed": 12,
  "music": { "sections": [ {"t": 0, "mood": "mystery", "energy": 0.5},
                           {"t": 41.0, "mood": "tense", "energy": 0.35},
                           {"t": 68.5, "mood": "epic", "energy": 0.8} ],
             "stop_at": 92.0, "drone": true, "under_voice_db": 10 },
  "sfx": [ {"t": 0.0, "kind": "whoosh"}, {"t": 6.2, "kind": "ghanti"}, {"t": 12.9, "kind": "impact", "gain_db": -2} ],
  "tail": 1.5 }
```
- Plan the music from the five script parts: hook (a clear opening colour), escalation (energy rising section by section), pivot (drop to sparse or tense), execution (driving), resolution (lands on a resolved section, or stops cold for a haunting ending). `stop_at` = the start of the twist line or the end; the music fades out over the last 1.2 s before it.
- Moods: `curious`, `playful`, `tense`, `wonder`, `calm`, `mystery`, `epic`, `sad`, `desi` (Bhairav-like colour). Energy 0–1: above 0.35 adds a plucked arpeggio, above 0.5 adds kick and hi-hat, above 0.7 adds snare. For 1–2 minutes use 3–6 sections so the music develops.
- `"drone": true` adds a soft tanpura-like Sa–Pa drone under the music — good for Indian settings, old kingdoms, mystery.
- New `seed` for every video.

## Effects (`kind`)
whoosh (`"up": false` for a falling one), swish, pop (`pitch`), boing (`pitch`), thud, impact, crash, click, tick, ding (`note` MIDI), chime, ghanti (temple bell), sparkle, splash, step (`"surface": "stone" | "soft"`), creak, rumble (`dur`), wind (`dur`), zap, slide_up, slide_down, riser (`dur`), drum (`"drum": "kick" | "snare" | "hat"`), dhol, gulp, bubble, buzz (`dur`), clang. Optional `gain_db`, `pan` (−1 to 1).
- An effect on every whip and flash (whoosh / swish), on the signature moment of each shot (rain → wind, fire → rumble, coins → clang/tick), on impacts and falls, on visible footsteps, on appear/vanish (pop / sparkle) and on the twist (ghanti, ding, chime or impact). About one effect every 2–4 s; never stack effects on top of key words.
- Times are on the final voice clock (`words.json`). Hits land on the frame of the event.

## Make it
```
python3 SKILL/scripts/make_sound.py SHORT/audio/sound.json SHORT/voice/final.wav SHORT/audio
```
Writes `mix.wav` (48 kHz stereo, voice length + tail), `stems/` (voice, music, sfx) and `sound_report.json`.
The mix: voice set to its level with plain gain only (no EQ/compression), music about 10 dB under the voice and ducked a further 4 dB while the voice speaks, effects peaking well under the voice, master about −14.5 LUFS, true peak −1.2 dBTP or lower.
Then set `"duration"` in story.json to `sound_report.json` → `seconds`, and make the last shot end there.
