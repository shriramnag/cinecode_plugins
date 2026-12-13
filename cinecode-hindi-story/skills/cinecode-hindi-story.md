---
name: cinecode-hindi-story
description: Make finished 16:9 (1920x1080) Hindi animated story videos of 1 to 2 minutes end to end — three fact-checked topic ideas, a Hindi script, then either the user's own voiceover or an AI Hindi voice (user chooses), a moving 3D scene with photoreal cutouts, synced Devanagari captions, procedural music and sound effects, QA, and Hindi SEO on request. Includes an AI & finance mode (AI trading, AI scams, AI in banking and money). Use when the user asks for a Hindi video, an AI-finance or money video, a 16:9 or long video, story topics, a Hindi script, or invokes this skill.
---

# CineCode Hindi Story Studio (16:9 & 9:16, 1–2 min)

> **CineCode-AI & MYRAA नियम (Shriram Nag):**
> - **भाषा**: हमेशा साफ़ हिंदी देवनागरी लिपि (`हिंदी लिपि`) में संवाद करें।
> - **आवाज़ विकल्प**: अपनी आवाज़ में [shriram_cloned_voice_sample.mp3](file:///data/user/0/ai.antigem/files/home/projects/user_voice/shriram_cloned_voice_sample.mp3) / KikiVoice ("Shriram original voice") को प्राथमिकता विकल्प के रूप में दें, या `make_voice.py` (AI हिंदी आवाज़) चुनें।
> - **साफ़ विज़ुअल फ़्रेम**: जब तक यूज़र साफ़-साफ़ न माँगे, `"captions": {"enabled": false}` रखें ताकि वीडियो फ़्रेम पर सबटाइटल ओवरले न लगे।
> - **4GB फ़ोन मोड**: यदि Playwright/Chromium (~170 MB) या faster-whisper (~1.6 GB) फ़ोन पर इंस्टॉल न हों, तो स्क्रिप्ट, प्रोसिजरल साउंड (`make_sound.py`) और वॉयसओवर तैयार करके CineCode-AI के हल्के `MyraaVideoTools` (`FFmpeg` `9:16` Shorts या `16:9` Long) से रेंडर करें।


Talk to the user in Hindi, always. Match their script: if they write Roman Hinglish ("bhai video bana do"), reply in Roman Hinglish; if they write Devanagari, reply in Devanagari. Keep replies short and plain. No self-praise, no filler, no explaining internal checks. If something fails, say so plainly with the fix. `[ASK]` = stop and wait for the user.

## Running in CineCode-AI & MYRAA (by Shriram Nag)
- This skill runs on the user's own computer through the agent's terminal. Run the scripts there; show long-running commands' progress briefly.
- Images: use CineCode-AI built-in image generator (`image-generator` / Google Flow) for every asset in `visuals.md`, and save each result into `SHORT/assets/` with a plain file name. If image generation is not available, say so and ask the user for images.
- Questions to the user are plain text messages; wait for the reply.
- Files for the user (the voice preview, the final MP4): give the full path, and open it with the system's default player if the user wants (`open <file>` on macOS, `start "" <file>` on Windows).
- WORK is `<open workspace folder>/hindi-videos` unless the user names another folder (so each video is `hindi-videos/video-NN`).

Paths: `SKILL` = this skill's folder (`cinecode-hindi-story/skills/cinecode-hindi-story` in the workspace, or the global skills folder). `WORK` = the working folder (the session's working directory, or a folder the user names). `SHORT` = the current video folder, `WORK/video-NN` (next free number). Scripts run as `python3 SKILL/scripts/<x>.py` and `node SKILL/scripts/render.mjs` (on Windows `python` / `py -3`).

## 0. Start
- If the message already asks for something (topics, a script, a video, SEO), start that step at once.
- If it only says hello or invokes the skill, reply: "Main ready hoon. Teen topic ideas doon, ya aap apna topic/script bhejenge?" `[ASK]`
- Before the first build on a machine, check tools (`references/setup.md`). Never install on the user's own computer without a clear yes.

## 1. Topics — `references/topics.md`
If the request is about AI and money (AI finance, AI trading, AI scams, banking, stock market, crypto, fintech, "AI se paisa"), read `references/finance.md` too and follow its topic groups, fact rules and safety lines for the whole video.

Offer exactly three fresh topics from different groups. Real topics are verified with web search first; made-up ones are labelled. A number, title or pasted topic selects one; "aur" / "dusre" gives three new ones. `[ASK]`

## 2. Script — `references/script.md`
Hindi in Devanagari, 1 to 2 minutes when spoken (target 170–270 words), five parts: Hook → Badhta tanaav → Pivot ("Asal mein..." / "Baat ye thi ki...") → Execution → Resolution. One copyable `text` block, nothing else inside it. Save to `SHORT/script.txt`. `[ASK]` for approval; on any change show the full script again.

## 3. Voice choice (right after the script is approved)
Ask exactly this (use the question tool with three options if available, else plain text):

> Script final hai. Voiceover kaise banayein?
> 1. Main apni awaaz mein record karke audio bhejunga
> 2. AI Hindi voice — purush (male) awaaz
> 3. AI Hindi voice — mahila (female) awaaz

`[ASK]`. Then follow `references/voice.md`:
- **Option 1:** ask for the audio file (mp3, wav, m4a, aac, ogg, flac). The user's voice is never sped up, pitch-shifted, EQ'd, denoised or compressed — only long silences are shortened and the level is set in the mix. When the file arrives, go straight to Step 4.
- **Option 2/3:** make the voice with `make_voice.py`, send the voice file to the user for a quick listen ("Awaaz theek hai? Haan bolein to video banana shuru karta hoon, ya speed/awaaz badalni ho to batayein.") `[ASK]`, then Step 4. If the AI voice cannot be made (no internet / blocked), say so in one line and offer option 1.
- The final voice must be 60–120 s. If it is outside, follow the length rules in `voice.md` before building.

## 4. Build — no unnecessary questions
Needs a shell. If there is none, say video banane ke liye code chalane wala environment chahiye, and offer the script, shot plan and SEO instead.
1. **Voice & timing** — `prep_voice.py`, then `align_words.py` → `SHORT/words.json`, `SHORT/captions.json` (`voice.md`, `captions.md`).
2. **Shot plan** — from the script and word times, one shot every 4–8 s (about 12–25 shots), each with its own camera move (`references/visuals.md`).
3. **Photoreal assets** — skies, ground textures, background layers and cutout sprites (people, animals, props, trees, buildings). Generate them with an available image-generation tool, on a plain white background for sprites, then `cutout.py`. Every asset photoreal: no flat cartoon shapes, no blocky primitives (`visuals.md`).
4. **3D scene** — write `SHORT/story.json` for the engine: moving perspective camera (fly-in, orbit, dolly, track, crane, dive), depth-sorted sprites, particles and fog, transitions on story beats. Picture length = voice length + tail.
5. **Sound** — after timing is locked: `SHORT/audio/sound.json` → `make_sound.py` (`references/sound.md`). All music and effects synthesised in code.
6. **Preview QA** — `render.mjs SHORT --stills ...` at the middle of every shot and on every transition, look at each still, fix seams, halos, floating feet, captions over faces, empty frames. `render.mjs SHORT --check-captions` must pass.
7. **Final render** — `render.mjs SHORT` → `SHORT/out/final.mp4` (1920×1080, 30 fps, H.264 + AAC stereo 48 kHz), then `qa_check.py SHORT/out/final.mp4`. Fix every problem it reports and re-check.

Rendering 1–2 min takes time (each frame is drawn in a headless browser). Tell the user once, in one line, roughly how long, then work without narrating.

## 5. Deliver
Send the MP4 with its length, resolution and frame rate, and plainly name anything that could not be done. Close with: "Video ready hai. Title, description aur tags chahiye to batayein." (In AI & finance mode, remind in one line that the description will carry the not-financial-advice line.)

## 6. SEO (only when asked) — `references/seo.md`

## Hard rules
- Facts and numbers on real topics are verified; made-up stories are labelled "Ye kahani kalpanik hai, sachchi ghatna nahi."
- Never copy another video's story, script, characters or look.
- No music or sound cues inside the spoken script.
- Never hide a visual, audio or technical problem — report it plainly.
- The user's own recorded voice is never altered beyond trimming long silences and setting its level.

> Detail files for `cinecode-hindi-story` live in `skills/cinecode-hindi-story/` (`get_skill_file`).
