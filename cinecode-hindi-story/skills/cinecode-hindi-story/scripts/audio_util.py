"""Shared audio helpers: decode with ffmpeg, write WAV, BS.1770 loudness, true peak, limiter.
Only numpy + scipy + the ffmpeg binary are needed."""
import json
import subprocess
import wave

import numpy as np
from scipy.signal import lfilter, resample_poly

SR = 48000


def decode(path, sr=SR, channels=2):
    """Decode any audio file to float32 array of shape (n, channels)."""
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-acodec", "pcm_f32le",
           "-ac", str(channels), "-ar", str(sr), "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).copy()


def write_wav(path, x, sr=SR):
    """Write float array (n,) or (n, ch) as 24-bit PCM WAV."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = x[:, None]
    x = np.clip(x, -1.0, 1.0)
    ints = np.round(x * 8388607.0).astype(np.int32)
    b = ints.astype("<i4").tobytes()
    # keep the 3 low bytes of each little-endian int32
    arr = np.frombuffer(b, dtype=np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(str(path), "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(3)
        w.setframerate(sr)
        w.writeframes(arr)


def _k_weight(x, sr=SR):
    # ITU-R BS.1770-4 pre-filter + RLB filter, coefficients for 48 kHz
    if sr != 48000:
        x = resample_poly(x, 48000, sr, axis=0)
    b1 = [1.53512485958697, -2.69169618940638, 1.19839281085285]
    a1 = [1.0, -1.69065929318241, 0.73248077421585]
    b2 = [1.0, -2.0, 1.0]
    a2 = [1.0, -1.99004745483398, 0.99007225036621]
    return lfilter(b2, a2, lfilter(b1, a1, x, axis=0), axis=0)


def lufs(x, sr=SR):
    """Integrated loudness (LUFS) with absolute and relative gating."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = x[:, None]
    y = _k_weight(x, sr)
    blk, hop = int(0.4 * 48000), int(0.1 * 48000)
    if len(y) < blk:
        return -70.0
    n = 1 + (len(y) - blk) // hop
    p = np.array([np.sum(np.mean(y[i * hop:i * hop + blk] ** 2, axis=0)) for i in range(n)])
    l_blk = -0.691 + 10 * np.log10(p + 1e-12)
    keep = p[l_blk > -70]
    if len(keep) == 0:
        return -70.0
    rel = -0.691 + 10 * np.log10(np.mean(keep)) - 10
    keep = p[(l_blk > -70) & (l_blk > rel)]
    if len(keep) == 0:
        return -70.0
    return float(-0.691 + 10 * np.log10(np.mean(keep)))


def true_peak_db(x):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = x[:, None]
    up = resample_poly(x, 4, 1, axis=0)
    return float(20 * np.log10(np.max(np.abs(up)) + 1e-12))


def limit(x, ceiling_db=-1.2, sr=SR, look_ms=5.0, release_ms=80.0):
    """Look-ahead peak limiter working on the 4x oversampled signal."""
    x = np.asarray(x, dtype=np.float64)
    mono = x.ndim == 1
    if mono:
        x = x[:, None]
    ceil = 10 ** (ceiling_db / 20)
    for _ in range(4):
        up = np.max(np.abs(resample_poly(x, 4, 1, axis=0)), axis=1)
        need = np.minimum(1.0, ceil / np.maximum(up, 1e-12))
        n = len(x)
        need = need[:n * 4].reshape(n, 4).min(axis=1) if len(need) >= n * 4 else np.resize(need, n)
        if need.min() >= 0.9999:
            break
        la = max(1, int(look_ms * sr / 1000))
        # minimum over the look-ahead window (so gain is already down when the peak arrives)
        from scipy.ndimage import minimum_filter1d
        g = minimum_filter1d(need, size=2 * la + 1, mode="nearest")
        # smooth release (one-pole), attack is instant because of the min filter
        rel = np.exp(-1.0 / (release_ms * sr / 1000))
        smooth = lfilter([1 - rel], [1, -rel], g, zi=[rel])[0]
        out = np.minimum(g, smooth)
        x = x * out[:, None]
    return x[:, 0] if mono else x


def envelope(x, sr=SR, win_ms=50):
    """RMS envelope of a mono or stereo signal, sample-aligned."""
    x = np.asarray(x, dtype=np.float64)
    if x.ndim > 1:
        x = x.mean(axis=1)
    w = max(1, int(win_ms * sr / 1000))
    k = np.ones(w) / w
    return np.sqrt(np.convolve(x * x, k, mode="same"))


def dump(path, obj):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
