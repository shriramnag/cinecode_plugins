# Setup (first build on a machine, or when something is missing)

Check first, install only what is missing:
```
ffmpeg -version | head -1          # need 6+
node -v                            # need 18+ (22 recommended)
python3 -c "import numpy, scipy, PIL; print('py ok')"
node -e "require('playwright')" 2>/dev/null || echo "no playwright"
python3 -c "import faster_whisper" 2>/dev/null || echo "no faster-whisper"   # needed for Path A (own voice)
python3 -c "import edge_tts" 2>/dev/null || echo "no edge-tts"              # needed for Path B (AI voice)
```

## On the user's own computer
Never install without a clear yes. Tell them in Hindi, in one message, what is already there and what is missing (name, what it is for, size), then ask: "Kya main ye install kar doon?" `[ASK]`. If no, install nothing and stop.
- System tools (OS package manager): Node.js, FFmpeg, Python 3.10+. macOS: `brew install node ffmpeg python`; Windows: `winget install OpenJS.NodeJS.LTS Gyan.FFmpeg Python.Python.3.12`; Linux: apt/dnf/pacman. Commands that need a password (sudo, the Homebrew installer): give them in a code block for the user's own terminal and wait.
- In WORK (local, nothing global):
  ```
  npm init -y && npm i playwright && npx playwright install chromium        # ~170 MB, the renderer's browser
  python3 -m venv .venv && . .venv/bin/activate                              # Windows: .venv\Scripts\activate
  pip install numpy scipy pillow faster-whisper edge-tts gTTS                # faster-whisper downloads its Hindi-capable model (~1.6 GB) on first use
  ```
  `pip install rembg` is optional (better cutouts on busy backgrounds, ~180 MB model).
- A graphics card makes rendering much faster. Without one, 1 minute of video takes roughly 5–15 minutes to render.
- Disk: about 3 GB for setup, 1–2 GB per video while rendering.

## In a cloud sandbox (no user computer involved)
Install what is missing without asking (`pip install --break-system-packages ...`, `npm i playwright`). If a download is blocked by the network, say exactly which one and what it is needed for:
- faster-whisper model blocked → own-voice timing cannot be measured here; ask the user to run it on their computer, or use the AI voice path (edge-tts gives timings itself).
- edge-tts and gTTS blocked → the AI voice is not possible here; ask for the user's own recording.

The engine (three.js 0.170 and the Baloo 2 font) is bundled in `SKILL/engine/` and needs no download.

When everything is ready, say: "Sab ready hai. Video banane ke liye bolein: video banao." Nothing else.
