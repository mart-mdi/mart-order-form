# The zip hoodie: the pullover's front photo with a full-length zipper drawn on. (It has pockets, as the
# pullover does, but they don't show on the photo, so none are drawn; the form says so in the Style step.) Run from tools/hoodie3d after the pullover fronts exist in public/hoodie3d:
#   python zip.py ../../public/hoodie3d
# Writes s_tex_<c>_zip_front{,_none,_20,_26,_28}.png next to them. The zip hoodie's back, depth maps
# and year layout are the pullover's own (s_meta.json: "back", "depth"), so nothing else is made here.
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DIR = sys.argv[1] if len(sys.argv) > 1 else "../../public/hoodie3d"
SS = 4  # drawn 4x larger, then scaled down: smooth edges at the texture's small size

# measured on each photo (texture pixels): x = the body's centre line (the outline's midpoint, ~229 on
# every row from hood to hem), top = where that line meets the hood's lower edge, hem = bottom of the hem.
# The zip is a straight vertical line there: following the hood's off-centre V made it lean.
# Metal: silver teeth and puller on sage, black on black.
GEOM = {
    "black": {"x": 229, "top": 119, "hem": 472, "teeth": (34, 34, 37), "tick": (92, 94, 100),
              "metal": (26, 26, 29), "shine": (96, 98, 105)},
    "sage": {"x": 229, "top": 116, "hem": 471, "teeth": (168, 172, 178), "tick": (236, 238, 242),
             "metal": (176, 180, 186), "shine": (246, 247, 250)},
}
VARIANTS = ["", "_none", "_20", "_26", "_28"]


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))) / 255.0


def make(c, g, src):
    im = Image.open(src).convert("RGBA")
    W, H = im.size
    a = np.asarray(im).astype(float)
    rgb, alpha = a[..., :3], a[..., 3]
    fab = np.median(rgb[alpha > 250], axis=0)
    nx, ny, hem = g["x"], g["top"], g["hem"]
    zx = lambda y: nx   # straight down the body's centre

    def layer():
        L = Image.new("L", (W * SS, H * SS), 0)
        return L, ImageDraw.Draw(L)
    S = lambda pts: [(x * SS, y * SS) for x, y in pts]
    down = lambda L: np.asarray(L.resize((W, H), Image.LANCZOS)).astype(float) / 255.0

    out = rgb.copy()

    # ---- the zipper: tape, coil teeth, and the puller at the neck ----
    zl, zd = layer()
    tl, td = layer()
    sl, shd = layer()
    for y in np.arange(ny + 1, hem + 0.01, 0.25):
        x = zx(y)
        td.line(S([(x - 3.6, y), (x + 3.6, y + 0.25)]), fill=255, width=SS)
    tape = down(tl)
    for y in np.arange(ny + 1, hem, 1.0):    # coil teeth, one bright tick per pixel row, interlocking
        x = zx(y)
        zd.line(S([(x - 1.6, y), (x + 1.6, y + 0.45)]), fill=255, width=int(0.55 * SS))
    teeth = down(zl)
    # the fabric dips into the zip a little: darker just outside the tape on both sides
    for y in np.arange(ny + 1, hem, 0.5):
        x = zx(y)
        shd.line(S([(x - 5.6, y), (x - 3.6, y)]), fill=170, width=SS)
        shd.line(S([(x + 3.6, y), (x + 5.6, y)]), fill=170, width=SS)
    edge = blur(down(sl), 0.6)
    out = out * (1 - 0.45 * edge[..., None])
    tape_c = fab * 0.72
    out = out * (1 - tape[..., None]) + tape_c * tape[..., None]
    core = np.zeros((H, W))
    for y in range(int(ny) + 1, int(hem)):
        x = zx(y)
        for xx in range(int(x - 2), int(x + 3)):
            core[y, xx] = max(0, 1 - abs(xx - x) / 1.9)
    core = np.clip(core, 0, 1)
    teeth_c = np.array(g["teeth"], float)
    out = out * (1 - core[..., None] * 0.9) + teeth_c * (core[..., None] * 0.9)
    tick = np.array(g["tick"], float)
    out = out + (tick - out) * (teeth * core * 0.55)[..., None]

    # puller: slider at the top of the zip and its tab hanging over it, gunmetal with a highlight
    pl, pd = layer()
    pli, pdi = layer()
    sx, sy = zx(ny + 2), ny + 2
    pd.rounded_rectangle(S([(sx - 3.2, sy), (sx + 3.2, sy + 8)]), radius=1.6 * SS, fill=255)
    pd.rounded_rectangle(S([(sx - 2.3, sy + 6), (sx + 2.3, sy + 20)]), radius=1.4 * SS, fill=255)
    pdi.line(S([(sx - 1.6, sy + 1.2), (sx - 1.6, sy + 6.5)]), fill=255, width=int(0.9 * SS))
    pdi.line(S([(sx - 1.1, sy + 8), (sx - 1.1, sy + 18.5)]), fill=255, width=int(0.8 * SS))
    pshadow, _ = layer()
    ImageDraw.Draw(pshadow).rounded_rectangle(S([(sx - 2.3, sy + 7), (sx + 4.3, sy + 22)]), radius=1.6 * SS, fill=255)
    ps = blur(down(pshadow), 1.2)
    out = out * (1 - 0.5 * ps[..., None])
    body, shine = down(pl), down(pli)
    metal = np.array(g["metal"], float)
    out = out * (1 - body[..., None]) + metal * body[..., None]
    out = out + (np.array(g["shine"], float) - out) * (shine * body * 0.8)[..., None]

    res = np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8)
    return Image.fromarray(res, "RGBA")


for c, g in GEOM.items():
    for v in VARIANTS:
        src = f"{DIR}/s_tex_{c}_front{v}.png"
        make(c, g, src).save(f"{DIR}/s_tex_{c}_zip_front{v}.png", optimize=True)
        print("wrote", f"s_tex_{c}_zip_front{v}.png")
