# Voice

Two paths, chosen by the user right after the script is approved (SKILL.md, step 3). Both end with
`SHORT/voice/final.wav`, `SHORT/words.json` and `SHORT/captions.json`.

## Path A — the user's own recording
1. Ask for the file: "Apni awaaz ka audio bhej dijiye (mp3, wav, m4a, aac, ogg ya flac). Script ke hisaab se hi bolein; thoda idhar-udhar chalega."
2. Copy it to `SHORT/voice/` (keep the original name), then:
   ```
   python3 SKILL/scripts/prep_voice.py SHORT/voice/<file> SHORT/voice/final.wav
   ```
   This only trims silence at the start and end and shortens pauses longer than 1.0 s to 0.5 s. Nothing else touches the voice: no speed change, no pitch change, no EQ, no noise removal, no compression.
3. Word timings with faster-whisper (Hindi), matched to the approved script:
   ```
   python3 SKILL/scripts/align_words.py SHORT/voice/final.wav SHORT/script.txt SHORT
   ```
   Default model `large-v3-turbo`; on a machine with under 6 GB RAM or no GPU use `--model small` (less accurate times, still usable). `match_ratio` in the report should be 0.75 or more. Below that the user probably read a different text: compare, and if they changed the wording, update `SHORT/script.txt` to what they actually said (captions must match the voice), then run again.

## Path B — AI Hindi voice
1. ```
   python3 SKILL/scripts/make_voice.py SHORT/script.txt SHORT/voice --voice male     # or female
   ```
   male = hi-IN-MadhurNeural, female = hi-IN-SwaraNeural (edge-tts, free, needs internet access to speech.platform.bing.com). Fallback gTTS (needs translate.google.com). Use `--rate +6%` etc. only to fix length.
   If both fail, say: "AI awaaz abhi nahi ban paa rahi (internet/service block hai). Aap apni awaaz mein record karke bhej dein, ya baad mein try karein." Do not invent another way around the block.
   If a voiceover/text-to-speech connector is available in the session and the user prefers it, it may be used instead; it must speak the exact script in Hindi.
2. Trim and keep the TTS word timings in sync:
   ```
   python3 SKILL/scripts/prep_voice.py SHORT/voice/raw.mp3 SHORT/voice/final.wav --words SHORT/voice/tts_words.json --words-out SHORT/voice/tts_words_final.json
   python3 SKILL/scripts/align_words.py SHORT/voice/final.wav SHORT/script.txt SHORT --tts-words SHORT/voice/tts_words_final.json
   ```
   (gTTS gives no word timings: run align_words.py without `--tts-words`, it uses faster-whisper.)
3. Send `SHORT/voice/final.wav` to the user to listen to, and wait for a yes before building.

## Length check (both paths), on final.wav
- 60–120 s: build.
- Over 120 s: AI voice → shorten the script (cut a sentence or two from the escalation), show it, remake the voice; a rate up to +8 % is fine for small overruns. Own voice → never speed it up; tell the user the length and ask whether to keep it as it is or have the script shortened for a new recording.
- Under 60 s: AI voice → add detail to the escalation or execution, show it, remake. Own voice → tell the user and ask the same way.
State the length in one line either way.
