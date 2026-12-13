---
name: Blender for Android guide
description: Building, packaging, installing and crash-debugging Blender for Android.
---

> **v8 tool routing:** the tool names below are action aliases. The MCP surface exposes six category hubs plus `blender_tools` and `blender_call`. Call `blender_tools` for the category/action schema, then the matching hub with `{tool:"<action>", ...params}`. Legacy names such as `blender_model` still work through `blender_call({tool:"blender_model", args:{...}})`. Prefer hub calls: they load only the schema you ask for.


# Blender for Android: build, deploy, debug

Blender Forge bundles the practical knowledge from the Blender for Android source tree
(`blender_for_android-5.3.1-android`), adapted for the `blender_android` tool. The full upstream
guides are in `reference/` (GPL, attribution in `reference/README.md`).

## Tool mapping

| `task` | What it returns |
| --- | --- |
| `build_full` | `python3 build_files/android/build.py full` |
| `repackage` | same + `--repackage` (Python/keymap/datafile/asset changes) |
| `reconfigure` | same + `--reconfigure` (version/DNA/feature-flag changes) |
| `deps` | `build_files/android/deps/build.sh` |
| `install` | `adb install -r "$BUILD_BASE/apk/blender-full-latest.apk"` |
| `run` | `adb shell am start -n org.blender.blender/.BlenderActivity` |
| `crash_log` | `adb logcat -d -b crash` |
| `screenshot` | `adb exec-out screencap -p > shot.png` |
| `clear_payload` | `adb shell pm clear org.blender.blender` (**destructive**, ask first) |
| `push_payload` | example `unzip -p` of a file from the staged runtime |
| `source_map` | where each guide/build file lives in the source tree |

Pass `config: "lite"` for the lite build, `serial` to target a device. The tool returns ready
commands; it does not run them.

## Environment

| Thing | Value |
| --- | --- |
| Working copy (upstream guide) | `/root/blender-android-fast` (WSL Ubuntu 26.04) |
| Build base | `/root/blender_android_deps` |
| SDK / JDK / NDK | owned by `build_files/android/env.sh` — do not hardcode |
| Host compiler | `ANDROID_HOST_CC=gcc-15 ANDROID_HOST_CXX=g++-15` |
| APK archive | `$BUILD_BASE/apk/blender-full-latest.apk` |
| Package / activity | `org.blender.blender` / `.BlenderActivity` |
| Minimum Android | Android 12 (API 31) |

## The four silent traps

These are the failures where the build says success and the phone runs old code.

### 1. Python / assets / datafiles need `--repackage`

`build.py` chooses the cheapest path:

| Path | When | Updates |
| --- | --- | --- |
| fast | default when a stage exists | `libblender.so` only |
| compile + repackage | `--repackage`, `--clean`, `--validation`, `--debuggable`, or no stage | native libs + runtime payload |
| full | no `build.ninja` | configure, compile, package |

A C++ edit lands with a plain build. A Python script, keymap, datafile, asset or manifest edit does
**not**. Rebuild with:

```bash
python3 build_files/android/build.py full --repackage
```

### 2. A version or DNA change needs `--reconfigure`

The fast path does not rebuild the host generators (`makesdna`, `makesrna`). A changed
`BLENDER_FILE_SUBVERSION` or DNA header leaves the binary and generated data disagreeing. The app
installs and dies before `android_main` logs anything — no Java exception, no crash buffer entry.

```bash
python3 build_files/android/build.py full --reconfigure
ls -l --time-style=+%H:%M "$BUILD_BASE/build_host_tools_full/bin/"
```

### 3. The device unpacks the runtime once

`BlenderActivity.extractRuntimeIfNeeded()` writes `.installed-<version>-<revision>` under
`<filesDir>/blender/5.3`. The revision is a hash of the payload archive (`blender_runtime.rev`), so
a changed payload normally invalidates it. If the old payload is still running:

```bash
adb shell pm clear org.blender.blender
```

This also erases user preferences. **Ask the user before running it.** Config lives in
`<filesDir>/config/5.3`, outside the payload root.

### 4. Exit codes are lost through `wsl.exe`

`wsl.exe ... bash -lc '...'; echo $?` prints `0` even when the command failed. Never trust the exit
code. Grep the log:

```bash
grep -E "archive\]|failed|error:" /root/apk_build.log | tail -5
```

## Building and deploying

```bash
MSYS_NO_PATHCONV=1 wsl.exe -d ubuntu-26.04 bash -lc \
  'cd /root/blender-android-fast && python3 build_files/android/build.py full > /root/apk_build.log 2>&1; \
   grep -E "archive\]|failed|error:" /root/apk_build.log | tail -5'
```

Run it in the background: a full build is 20+ minutes, an incremental C++ change about 5 minutes.
Useful flags: `--repackage`, `--clean`, `--install`, `--run`, `--keep N`, `--no-archive`,
`--build-base DIR`, `-s SERIAL`.

Every build is archived as `blender-full-<date>-<time>.apk`, with `blender-full-latest.apk`
hard-linked to the newest.

Install and start:

```bash
adb install -r "$BUILD_BASE/apk/blender-full-latest.apk"
adb shell am start -n org.blender.blender/.BlenderActivity
adb shell 'for i in 1 2 3 4 5 6; do sleep 2; pidof org.blender.blender; done'
```

The last loop proves the process survived startup. A Vulkan or payload failure exits within seconds.

## Verifying the build contains the change

```bash
find "$BUILD_BASE/build_android_full" -name 'YOURFILE.cc.o' -newermt '-10 minutes'
unzip -p "$BUILD_BASE/android_apk_stage_full/assets/blender_runtime.zip" scripts/path/file.py | grep 'your change'
```

If the object file or payload text is missing, the trap above applies.

## Crash debugging: measure, do not reason

### 1. The crash log is already on the device

```bash
adb -s "$SERIAL" logcat -d -b crash
```

`logcat -d` alone will not show native crashes — the crash buffer is separate. Read:

- signal and fault address (`(write)` vs `(read)` tells store vs load);
- `Process uptime` — a short repeat uptime means a startup loop, so the state is the bug;
- the first **named** frame; a bare `#00` is often static/inlined code called from `#01`.

### 2. Registers are hints, not evidence

On optimized ARM64, `x0`–`x28` rarely map cleanly to the named frame's arguments. Do not build a
theory from one register value. Instrument instead.

### 3. Reproduce with injected input

```bash
adb -s "$SERIAL" shell input tap 460 460
adb -s "$SERIAL" shell input swipe 150 600 150 300 700
adb -s "$SERIAL" shell input stylus swipe 150 600 150 300 700
adb -s "$SERIAL" exec-out screencap -p > shot.png
```

Check the foreground first (`adb shell dumpsys window | grep mCurrentFocus`); the phone is the
user's personal device.

Orientation is a variable:

```bash
adb shell settings get system accelerometer_rotation   # save
adb shell settings get system user_rotation
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 0          # portrait
```

Restore both afterwards.

### 4. Instrument every branch

CLOG cannot be enabled on Android (no argv). Log directly:

```cpp
#ifdef __ANDROID__
#  include <android/log.h>
#  define BLDBG(...) __android_log_print(ANDROID_LOG_INFO, "BLDBG", __VA_ARGS__)
#else
#  define BLDBG(...) ((void)0)
#endif
```

```bash
adb logcat -c && ...reproduce... && adb logcat -d -s BLDBG
```

Log at entry, at each branch and before each write. Print the actual values and the string being
worked on. Confirm the instrumentation shipped:

```bash
strings -a .../lib/arm64-v8a/libblender.so | grep -c "your format string"
```

`0` means the build did not include it, so an empty log proves nothing. C++ instrumentation is in
`libblender.so` and ships on the fast path; Python logging needs `--repackage`.

### 5. Clean up

Restore the original file from a copy, grep for the debug macro, apply the real fix, rebuild and
verify on the device before committing.

## "It built, installed, and nothing changed"

| Symptom | Check |
| --- | --- |
| Python/keymap/asset edit has no effect; C++ edits do | Trap 1 — rebuild with `--repackage` |
| Even a repackaged payload has no effect | Trap 2 — clear the app payload (ask first) |
| cmake complains about a missing `LIBDIR` | Trap 3 — `BUILD_BASE` |
| The build "succeeded" but produced nothing | Trap 4 — grep the log |
| An event-handling change is inert | Instrument; the UI layer has unreachable-looking paths |

## Source map

- `ANDROID_AI_GUIDE.md` — long-form port guide
- `build_files/android/build.py` — build driver
- `build_files/android/env.sh` — SDK/JDK/NDK paths
- `build_files/android/android_features_{common,full,lite}.cmake` — feature flags
- `build_files/android/apk/app` — Android app shell
- `build_files/android/tests/README.md` — test notes
- `.claude/skills/android-build/SKILL.md`
- `.claude/skills/android-crash-debug/SKILL.md`

Credits: Blender for Android port by **Wanderson M. Pimenta**, continuing **Simfeo**'s alpha port.
Blender by the **Blender Foundation**. GPL-3.0; see the plugin `LICENSE`.
