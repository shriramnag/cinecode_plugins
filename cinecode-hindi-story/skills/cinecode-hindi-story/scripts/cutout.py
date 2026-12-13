"""Cut a subject out of a flat or near-flat background (white, green, grey...) into a clean RGBA PNG.

Use it for sprites that were generated on a plain background ("on a plain pure white background").
  python cutout.py in.png out.png [--tol 38] [--soft 14] [--shrink 1]
If rembg is installed (pip install rembg), pass --rembg to use its model instead (better for busy backgrounds).
The result is trimmed to the subject with 8 px padding. Prints the output size and the kept area ratio.
"""
import argparse
import json

import numpy as np
from PIL import Image, ImageFilter


def flat_key(img, tol, soft, shrink):
    rgb = np.asarray(img.convert("RGB")).astype(np.float32)
    h, w, _ = rgb.shape
    # background colour = median of the border pixels
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg = np.median(border, axis=0)
    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))
    alpha = np.clip((dist - tol) / max(1, soft), 0, 1)
    # keep only background regions connected to the border (holes inside the subject stay opaque
    # unless they are clearly background)
    from scipy.ndimage import binary_fill_holes, label
    solid = alpha > 0.5
    filled = binary_fill_holes(solid)
    lab, n = label(filled)
    if n > 1:  # drop tiny specks
        sizes = np.bincount(lab.ravel())
        sizes[0] = 0
        keep = sizes >= max(200, 0.002 * h * w)
        filled = keep[lab]
    alpha = np.where(filled, np.maximum(alpha, (dist > tol * 0.6) * alpha), 0)
    a_img = Image.fromarray((alpha * 255).astype(np.uint8))
    if shrink > 0:
        a_img = a_img.filter(ImageFilter.MinFilter(2 * shrink + 1))
    a_img = a_img.filter(ImageFilter.GaussianBlur(0.8))
    # de-fringe: pull edge colours away from the background colour
    a = np.asarray(a_img).astype(np.float32) / 255
    with np.errstate(divide="ignore", invalid="ignore"):
        fg = np.where(a[..., None] > 0.05, (rgb - bg * (1 - a[..., None])) / np.maximum(a[..., None], 0.05), rgb)
    fg = np.clip(fg, 0, 255)
    return Image.fromarray(np.dstack([fg, a * 255]).astype(np.uint8), "RGBA")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inp")
    ap.add_argument("out")
    ap.add_argument("--tol", type=float, default=38)
    ap.add_argument("--soft", type=float, default=14)
    ap.add_argument("--shrink", type=int, default=1)
    ap.add_argument("--rembg", action="store_true")
    a = ap.parse_args()
    img = Image.open(a.inp)
    if a.rembg:
        from rembg import remove
        out = remove(img.convert("RGBA"))
    else:
        out = flat_key(img, a.tol, a.soft, a.shrink)
    bbox = out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if not bbox:
        print(json.dumps({"ok": False, "error": "nothing left after cutout; lower --tol"}))
        raise SystemExit(1)
    pad = 8
    bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(out.width, bbox[2] + pad), min(out.height, bbox[3] + pad))
    out = out.crop(bbox)
    out.save(a.out)
    al = np.asarray(out.getchannel("A")) > 8
    print(json.dumps({"ok": True, "file": a.out, "size": out.size, "kept_ratio": round(float(al.mean()), 3)}))


if __name__ == "__main__":
    main()
