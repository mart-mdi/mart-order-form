# The zip hoodie: the pullover's front photo with a full-length zipper and two split pouch pockets
# drawn on. Run from tools/hoodie3d after the pullover fronts exist in public/hoodie3d:
#   python zip.py ../../public/hoodie3d
# Writes s_tex_<c>_zip_front{,_none,_20,_26,_28}.png next to them. The zip hoodie's back, depth maps
# and year layout are the pullover's own (s_meta.json: "back", "depth"), so nothing else is made here.
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DIR = sys.argv[1] if len(sys.argv) > 1 else "../../public/hoodie3d"
SS = 4  # drawn 4x larger, then scaled down: smooth edges at the texture's small size

# measured on each photo (texture pixels): bottom of the neckline's V, where the hood's two edges meet;
# the middle of the hem rib; the seam on top of the rib; the bottom of the hem
GEOM = {
    "black": {"neck": (211, 127), "hem_x": 228, "rib": 442, "hem": 472},
    "sage": {"neck": (212, 122), "hem_x": 231, "rib": 433, "hem": 471},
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
    # print pixels (and a pixel round them): seams and shadows pass under the print, not over it
    ink = np.abs(rgb - fab).sum(axis=2) > 90
    ink = np.asarray(Image.fromarray(ink.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3))) > 0

    (nx, ny), hx, rib, hem = g["neck"], g["hem_x"], g["rib"], g["hem"]
    zx = lambda y: nx + (hx - nx) * (y - ny) / (hem - ny)   # the zip's line: neck to hem, following the photo's slight turn

    def layer():
        L = Image.new("L", (W * SS, H * SS), 0)
        return L, ImageDraw.Draw(L)
    S = lambda pts: [(x * SS, y * SS) for x, y in pts]
    down = lambda L: np.asarray(L.resize((W, H), Image.LANCZOS)).astype(float) / 255.0

    # ---- pockets: one each side of the zip, top edge level, opening slanting down to the side ----
    # (pocket outline in texture px: from the zip out along the top, down the slanted opening, along the rib)
    top = rib - 104
    seams, shade, lift, opening = layer(), layer(), layer(), layer()
    sd, hd, ld, od = seams[1], shade[1], lift[1], opening[1]
    for side in (-1, 1):
        zt, zb = zx(top), zx(rib)
        x_top = zt + side * 64          # where the top edge turns into the opening
        x_bot = zb + side * 106         # the opening reaches the side seam just above the rib
        y_bot = rib - 22
        inner_t, inner_b = zt + side * 5, zb + side * 5
        # top edge and the short side run down to the rib: a sewn seam with a fine topstitch beside it
        for pts in ([(inner_t, top), (x_top, top)], [(x_bot, y_bot), (x_bot + side * 1, rib)]):
            sd.line(S(pts), fill=200, width=int(1.1 * SS))
        for pts in ([(inner_t, top + 2.2), (x_top - side * 2, top + 2.2)],):
            # dashed topstitch
            (x0, y0), (x1, y1) = pts
            n = int(abs(x1 - x0) / 2.2)
            for k in range(0, n, 2):
                t0, t1 = k / n, (k + 1) / n
                ld.line(S([(x0 + (x1 - x0) * t0, y0), (x0 + (x1 - x0) * t1, y1)]), fill=150, width=int(0.8 * SS))
        # the opening: the pocket's edge sits on top of the body, so a shadow falls just outside it
        # (towards the side and down) and the folded edge itself catches the light
        ox, oy = side * 1.6, 1.4
        hd.line(S([(x_top + ox, top + oy), (x_bot + ox, y_bot + oy)]), fill=255, width=int(3.2 * SS))
        od.line(S([(x_top, top), (x_bot, y_bot)]), fill=255, width=int(1.0 * SS))
        # topstitch along the opening, inside the pocket
        n = int(np.hypot(x_bot - x_top, y_bot - top) / 2.2)
        for k in range(0, n, 2):
            t0, t1 = k / n, (k + 1) / n
            p = lambda t: (x_top + (x_bot - x_top) * t - side * 2.6, top + 2.4 + (y_bot - top - 2.4) * t)
            ld.line(S([p(t0), p(t1)]), fill=150, width=int(0.8 * SS))
        # a soft shadow under the pocket's top seam (the pouch bags out a little below it)
        hd.polygon(S([(inner_t, top + 1), (x_top, top + 1), (x_top - side * 3, top + 9), (inner_t, top + 9)]), fill=60)

    seam_a, shade_a, lift_a, open_a = down(seams[0]), blur(down(shade[0]), 0.9), down(lift[0]), down(opening[0])
    free = ~ink
    out = rgb.copy()
    dark = lambda m, k: out * (1 - k * (m * free)[..., None])
    out = dark(shade_a, 0.55)
    out = dark(seam_a, 0.45)
    hi = np.minimum(255, fab * 1.9 + 28)
    out = out + (hi - out) * (lift_a * free * 0.35)[..., None]
    out = out + (hi - out) * (open_a * free * 0.45)[..., None]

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
    teeth_c = fab * 0.42
    out = out * (1 - core[..., None] * 0.9) + teeth_c * (core[..., None] * 0.9)
    tick = np.minimum(255, fab * 1.5 + 34)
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
    metal = np.array([52, 53, 57.0])
    out = out * (1 - body[..., None]) + metal * body[..., None]
    out = out + (np.array([150, 152, 158.0]) - out) * (shine * body * 0.8)[..., None]

    res = np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8)
    return Image.fromarray(res, "RGBA")


for c, g in GEOM.items():
    for v in VARIANTS:
        src = f"{DIR}/s_tex_{c}_front{v}.png"
        make(c, g, src).save(f"{DIR}/s_tex_{c}_zip_front{v}.png", optimize=True)
        print("wrote", f"s_tex_{c}_zip_front{v}.png")
