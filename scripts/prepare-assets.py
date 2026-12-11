"""
BT asset preprocessing (re-runnable).

Input : public/assets/source/*.png   (RGBA sheets from the art direction)
Output: public/assets/uniforms/{teamId}-{cost}.webp   (50 files)
        public/assets/cards/frame-{1..5}.webp, card-back.webp, jersey-icon.webp
        public/assets/effects/*.webp   (event callouts, cost stars, chem banner)
        public/assets/logos/bt-logo.webp
        .harness/assets-contact.png    (visual check sheet)

Strategy
- Uniform sheets are 2 rows x 5 cols, but sleeves of neighbours touch.
  1) inside each row band, find the narrowest column between expected slot
     boundaries (column alpha minimum) -> vertical cuts
  2) inside each slot, take the largest opaque connected component
  3) the team label sits under the jersey hem: cut at the first row after the
     body where the opaque width collapses (< HEM_GAP px)
  4) feather: keep original alpha only within a 3px dilation of the component
- Alpha is preserved from source. We never key out black pixels.

Usage: python scripts/prepare-assets.py
"""
from __future__ import annotations

import os
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "assets" / "source"
OUT = ROOT / "public" / "assets"

TEAM_ORDER = [
    ["dragons", "panthers", "whales", "phoenix", "giants"],
    ["wolves", "foxes", "rhinos", "bears", "sharks"],
]
ROW_BANDS = [(150, 600), (590, 1060)]
SLOT_GUESS = [290, 575, 860, 1148]
OPAQUE = 240
HEM_GAP = 30
UNIFORM_MAX_H = 360


def largest_component(mask: np.ndarray) -> np.ndarray:
    lab, n = ndimage.label(mask)
    if n == 0:
        return mask
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    return lab == (int(np.argmax(sizes)) + 1)


def extract(img: np.ndarray, x0: int, x1: int, y0: int, y1: int, cut_hem: bool) -> Image.Image:
    region = img[y0:y1, x0:x1].copy()
    alpha = region[:, :, 3]
    comp = largest_component(alpha > OPAQUE)
    if cut_hem:
        prof = comp.sum(1)
        peak = int(np.argmax(prof))
        # first row below the widest point (shoulders) where width collapses
        below = np.where(prof[peak:] < HEM_GAP)[0]
        if len(below):
            comp[peak + int(below[0]):] = False
        comp = largest_component(comp)
    keep = ndimage.binary_dilation(comp, iterations=3)
    region[:, :, 3] = np.where(keep, alpha, 0)
    ys, xs = np.where(keep & (alpha > 0))
    pad = 2
    crop = region[max(ys.min() - pad, 0): ys.max() + pad, max(xs.min() - pad, 0): xs.max() + pad]
    return Image.fromarray(crop, "RGBA")


def save(im: Image.Image, path: Path, max_h: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if max_h and im.height > max_h:
        w = round(im.width * max_h / im.height)
        im = im.resize((w, max_h), Image.LANCZOS)
    im.save(path, "WEBP", quality=86, method=4)


def uniforms() -> list[Image.Image]:
    out = []
    for cost in range(1, 6):
        sheet = np.array(Image.open(SRC / f"uniforms-cost{cost}.png").convert("RGBA"))
        opaque = sheet[:, :, 3] > OPAQUE
        for r, (y0, y1) in enumerate(ROW_BANDS):
            cols = opaque[y0:y1].sum(0)
            cuts = [int(g - 40 + np.argmin(cols[g - 40: g + 40])) for g in SLOT_GUESS]
            edges = [0] + cuts + [sheet.shape[1]]
            for c in range(5):
                im = extract(sheet, edges[c], edges[c + 1], y0, y1, cut_hem=True)
                team = TEAM_ORDER[r][c]
                save(im, OUT / "uniforms" / f"{team}-{cost}.webp", UNIFORM_MAX_H)
                out.append(im)
    return out


# Card frame sheet: (x0, x1, y0, y1) rough boxes, refined by component
FRAME_BOXES = [
    (10, 300, 150, 630),
    (305, 588, 150, 630),
    (588, 862, 150, 630),
    (862, 1142, 150, 630),
    (1142, 1440, 120, 630),
]


def frames() -> list[Image.Image]:
    sheet = np.array(Image.open(SRC / "card-frames.png").convert("RGBA"))
    out = []
    for i, (x0, x1, y0, y1) in enumerate(FRAME_BOXES):
        im = extract(sheet, x0, x1, y0, y1, cut_hem=False)
        save(im, OUT / "cards" / f"frame-{i + 1}.webp")
        out.append(im)
    back = extract(sheet, 400, 720, 640, 1040, cut_hem=False)
    save(back, OUT / "cards" / "card-back.webp")
    icon = extract(sheet, 740, 990, 720, 990, cut_hem=False)
    save(icon, OUT / "cards" / "jersey-icon.webp")
    return out + [back, icon]


def rect(sheet: np.ndarray, x0: int, x1: int, y0: int, y1: int, feather: int = 14) -> Image.Image:
    """Crop keeping source alpha; edges are feathered so neighbouring glow never shows a hard cut."""
    region = sheet[y0:y1, x0:x1].copy()
    h, w = region.shape[:2]
    ramp_x = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / feather, 0, 1)
    ramp_y = np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / feather, 0, 1)
    region[:, :, 3] = (region[:, :, 3] * np.outer(ramp_y, ramp_x)).astype(np.uint8)
    im = Image.fromarray(region, "RGBA")
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


EFFECT_RECTS = {
    "hit": (28, 178, 905, 1010),
    "double": (180, 345, 905, 1010),
    "triple": (345, 505, 905, 1010),
    "homerun": (505, 662, 860, 1040),
    "strikeout": (684, 840, 880, 1030),
    "walk": (842, 985, 905, 1010),
    "steal": (985, 1180, 880, 1010),
    "chem-active": (1180, 1445, 865, 1040),
    "chem-banner": (10, 760, 530, 665),
}
STAR_RECTS = [(855, 960), (970, 1078), (1085, 1192), (1200, 1308), (1315, 1430)]


def effects() -> list[Image.Image]:
    sheet = np.array(Image.open(SRC / "stadium-ui.png").convert("RGBA"))
    out = []
    for name, (x0, x1, y0, y1) in EFFECT_RECTS.items():
        im = rect(sheet, x0, x1, y0, y1)
        save(im, OUT / "effects" / f"{name}.webp")
        out.append(im)
    for i, (x0, x1) in enumerate(STAR_RECTS):
        im = extract(sheet, x0, x1, 725, 840, cut_hem=False)
        save(im, OUT / "effects" / f"cost-star-{i + 1}.webp")
        out.append(im)
    return out


def logo() -> Image.Image:
    """BT wordmark sits on a navy banner. Key by brightness/red so it can sit on any dark bg."""
    sheet = np.array(Image.open(SRC / "stadium-ui.png").convert("RGBA")).astype(np.float32)
    x0, x1, y0, y1 = 95, 285, 12, 88
    reg = sheet[y0:y1, x0:x1].copy()
    r, g, b = reg[:, :, 0], reg[:, :, 1], reg[:, :, 2]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    white = np.clip((lum - 90) / 120, 0, 1)
    red = np.clip((r - np.maximum(g, b) - 40) / 80, 0, 1)
    a = np.maximum(white, red)
    reg[:, :, 3] = a * 255
    im = Image.fromarray(reg.astype(np.uint8), "RGBA")
    im = im.crop(im.getbbox())
    save(im, OUT / "logos" / "bt-logo.webp")
    return im


def contact(images: list[Image.Image]) -> None:
    cell = 180
    cols = 10
    rows = (len(images) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell, rows * cell), (40, 44, 60, 255))
    for i, im in enumerate(images):
        t = im.copy()
        t.thumbnail((cell - 8, cell - 8))
        sheet.alpha_composite(t, ((i % cols) * cell + 4, (i // cols) * cell + 4))
    (ROOT / ".harness").mkdir(exist_ok=True)
    sheet.save(ROOT / ".harness" / "assets-contact.png")


if __name__ == "__main__":
    os.chdir(ROOT)
    imgs = uniforms() + frames() + effects() + [logo()]
    contact(imgs)
    print(f"ok: {len(imgs)} assets written")
