# The zip hoodie: the pullover's front photo with a real zipper laid on. The zipper (coil, tape, the
# stitched placket either side and the puller) is cut from a photo of the actual black zip hoodie
# (raw_zip_black.jpg: the zip strip of a phone photo, garment flat on a table), straightened, and
# used as a detail layer (its brightness over the fabric's), so it takes the pullover photo's light.
# Black: the coil stays black. Sage and plum: coil and puller recoloured silver. (It has pockets, as the
# pullover does, but they don't show on the photo; the form says so in the Style step.)
# Run from tools/hoodie3d after the pullover fronts exist in public/hoodie3d:
#   python zip.py ../../public/hoodie3d
# Writes s_tex_<c>_zip_front{,_none,_20,_26,_28}.png. The back, depth maps and year layout are the
# pullover's own (s_meta.json: "back", "depth"), so nothing else is made here.
import sys
import numpy as np
from PIL import Image

DIR = sys.argv[1] if len(sys.argv) > 1 else "../../public/hoodie3d"

# the source strip: zip from the neck seam (TOP) to the bottom of the hem rib (HEM)
SRC, TOP, HEM, HALF = "raw_zip_black.jpg", 60, 2372, 75
# the coil's centre (y, x), read off ruler crops of the photo: an automatic tracker drifted at both
# ends, where the teeth open round the puller and where the zip curves through the hem rib
COIL = [(60, 161), (200, 162), (550, 156), (850, 162), (1200, 160), (1300, 156), (1600, 162),
        (1850, 167), (1950, 170), (2150, 177), (2250, 186), (2310, 197), (2330, 205), (2355, 215), (2372, 219)]

# texture pixels, measured on each pullover photo: neck = the V where the hood's two edges meet;
# x = the body's centre line (the outline's midpoint, ~229 on every row); hem = the garment's bottom
# edge at the centre (the zip's end stop sits on it). The photo's V sits ~17px left of centre, so the
# inner hood is slid over until the V is on the centre line, and the zip runs dead straight from it.
GEOM = {
    "black": {"neck": (212, 124), "x": 229, "hem": 496, "metal": None},
    "sage": {"neck": (213, 121), "x": 229, "hem": 495, "metal": (158, 162, 168)},
    "plum": {"neck": (222, 105), "x": 229, "hem": 495, "metal": (158, 162, 168)},
}
VARIANTS = ["", "_none", "_20", "_26", "_28"]


def smooth(v, n):
    p = np.pad(v, n // 2, mode="edge")
    return np.convolve(p, np.ones(n) / n, "valid")[: len(v)]


def strip():
    """The zip, straightened: rows TOP..HEM, columns CX-HALF..CX+HALF following the coil.
    Returns (detail, metal): brightness over the fabric's, and how much each pixel is metal."""
    L = np.asarray(Image.open(SRC).convert("L")).astype(float)
    ys, xs = np.array(COIL, float).T
    cx = smooth(np.interp(np.arange(TOP, HEM + 1), ys, xs), 41)
    H, cols = HEM - TOP + 1, np.arange(-HALF, HALF + 1)
    s = np.array([np.interp(cx[i] + cols, np.arange(L.shape[1]), L[y]) for i, y in enumerate(range(TOP, HEM + 1))])
    # the fabric's own brightness per row, from both edges (beyond the placket's stitching), blended across
    left, right = smooth(s[:, :12].mean(1), 61), smooth(s[:, -12:].mean(1), 61)
    t = np.linspace(0, 1, len(cols))
    ref = left[:, None] * (1 - t) + right[:, None] * t
    detail = np.clip(s / np.maximum(ref, 1), 0.25, 3.0)
    # metal: the coil all the way down, plus the slider and its ring tab near the top
    dx = np.abs(cols)
    metal = np.clip((9 - dx) / 3, 0, 1)[None, :].repeat(H, 0)
    rows = np.arange(H)
    puller = ((rows > 90) & (rows < 270)).astype(float)
    metal = np.maximum(metal, puller[:, None] * np.clip((30 - dx) / 4, 0, 1)[None, :] * (detail > 1.15))
    return detail, metal


def fit(a, w, h):
    return np.asarray(Image.fromarray(a.astype(np.float32), "F").resize((w, h), Image.LANCZOS))


def centre_hood(a, nx, ny, x0):
    """Slide the inner hood (the V, its two edges and the eyelets) sideways so the V lands on x0. The
    shift fades out towards the hood's outer edge and below the neckline, so the outline stays put."""
    H, W = a.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    wy = np.clip((yy - (ny - 75)) / 25, 0, 1) * np.clip(((ny + 30) - yy) / 22, 0, 1)
    wx = np.clip(1 - np.abs(xx - (nx + x0) / 2) / 85, 0, 1) ** 1.5
    sx = xx - (x0 - nx) * wy * wx                  # each output pixel takes the one this far to its left
    x_lo = np.clip(np.floor(sx).astype(int), 0, W - 2)
    t = (sx - x_lo)[..., None]
    rows = yy.astype(int)
    return a[rows, x_lo] * (1 - t) + a[rows, x_lo + 1] * t


def make(g, src, detail, metal):
    a = np.asarray(Image.open(src).convert("RGBA")).astype(float)
    (nx, top), x0, hem = g["neck"], g["x"], g["hem"]
    a = centre_hood(a, nx, top, x0)
    rgb, alpha = a[..., :3], a[..., 3]
    h = hem - top + 1
    xc = np.full(h, float(x0))   # dead straight down the centre
    w = int(round(detail.shape[1] * h / detail.shape[0])) | 1   # photo -> texture ~0.15 (the MDI logo agrees)
    d, m = fit(detail, w, h), np.clip(fit(metal, w, h), 0, 1)
    half = w // 2
    fade = np.clip((half - np.abs(np.arange(w) - half)) / 3, 0, 1)   # feather the strip's sides
    vfade = np.clip(np.minimum((np.arange(h) + 1) / 3, h - np.arange(h)), 0, 1)   # and its top (the stop stays crisp)
    # lay each row at its own x (sub-pixel): strip column u lands on texture x = xc - half + u
    X0 = int(np.floor(xc.min())) - half - 2
    W = int(np.ceil(xc.max())) + half + 3 - X0
    D, M, F = np.ones((h, W)), np.zeros((h, W)), np.zeros((h, W))
    for r in range(h):
        u = np.arange(W) + X0 - (xc[r] - half)
        D[r] = np.interp(u, np.arange(w), d[r], left=1, right=1)
        M[r] = np.interp(u, np.arange(w), m[r], left=0, right=0)
        F[r] = np.interp(u, np.arange(w), fade, left=0, right=0)
    d, m, fade, xl, w = D, M, F, X0, W
    out = rgb.copy()
    reg = out[top : hem + 1, xl : xl + w]
    # fabric: the placket's folds and stitching, but no lint specks; metal: the coil's sheen, a touch stronger
    dd = np.clip(d, 0.5, 1.5) * (1 - m) + np.clip(d, 0.25, 3.0) ** 1.4 * m
    lit = reg * dd[..., None]
    if g["metal"] is not None:   # silver: the photo's light and shade on a silver base, not on the fabric
        silver = np.array(g["metal"], float) * np.clip(d / 1.8, 0.45, 1.25)[..., None]
        lit = lit * (1 - m[..., None]) + silver * m[..., None]
    f = (vfade[:, None] * fade)[..., None]
    out[top : hem + 1, xl : xl + w] = reg * (1 - f) + lit * f
    return Image.fromarray(np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8), "RGBA")


detail, metal = strip()
for c, g in GEOM.items():
    for v in VARIANTS:
        make(g, f"{DIR}/s_tex_{c}_front{v}.png", detail, metal).save(f"{DIR}/s_tex_{c}_zip_front{v}.png", optimize=True)
        print("wrote", f"s_tex_{c}_zip_front{v}.png")
