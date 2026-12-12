# Second pass after prep.py: puts front and back on ONE shared outline so they can be stitched.
#  - scales both photos to the same height and lines them up (the back mirrored into the front's view)
#  - outline = union of both silhouettes, used as the alpha of both sides (so their edges match exactly)
#  - depth per side = rounded profile from the shared outline + that photo's own fold shading
#  - traces the outline as an ordered loop and samples the fabric colour just inside it, front and back,
#    for the side panel the viewer builds between them
# Writes s_tex_<c>_<side>.png, s_depth_<c>_<side>.png, s_meta.json.
import json, sys
import numpy as np
from PIL import Image

OUT = sys.argv[1]
old = json.load(open(f"{OUT}/meta.json"))


def shift(m, dy, dx):
    o = np.zeros_like(m); h, w = m.shape[:2]
    o[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return o


def box_blur(a, r):
    p = np.pad(a, r, mode="edge")
    c = p.cumsum(0); c = np.vstack([np.zeros((1, c.shape[1])), c]); a1 = (c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)
    c = a1.cumsum(1); c = np.hstack([np.zeros((c.shape[0], 1)), c]); return (c[:, 2 * r + 1:] - c[:, :-2 * r - 1]) / (2 * r + 1)


def erode(m, n):
    for _ in range(n):
        m = m & shift(m, 1, 0) & shift(m, -1, 0) & shift(m, 0, 1) & shift(m, 0, -1)
    return m


def dist_outside(outline, cap):
    # distance from the garment for pixels outside it; the canvas border is NOT an edge
    m = np.pad(~outline, cap + 2, constant_values=True)
    return distance(m, cap)[cap + 2:-(cap + 2), cap + 2:-(cap + 2)]


def distance(fg, cap=90):
    d = np.zeros(fg.shape, float); cur = fg.copy()
    for _ in range(cap):
        if not cur.any(): break
        d += cur; cur = erode(cur, 1)
    return d


def bleed(rgb, have_mask, n=60):
    # grow the garment's colours outward so any pixel of the shared outline has fabric colour
    col = rgb.astype(float) * have_mask[..., None]; have = have_mask.astype(float)
    for _ in range(n):
        nb = sum(shift(col, dy, dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        nh = sum(shift(have, dy, dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        grow = (have == 0) & (nh > 0)
        col[grow] = nb[grow] / nh[grow][:, None]; have = np.where(grow, 1.0, have)
    return np.clip(col, 0, 255)


def trace(mask):
    # Moore-neighbour boundary trace of the largest blob; returns an ordered list of (x, y)
    h, w = mask.shape
    ys, xs = np.where(mask)
    start = (int(xs[ys == ys.min()].min()), int(ys.min()))
    nbrs = [(-1, 0), (-1, -1), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1)]
    pts, cur, back = [start], start, 0
    for _ in range(20000):
        found = False
        for k in range(8):
            d = (back + 1 + k) % 8
            nx, ny = cur[0] + nbrs[d][0], cur[1] + nbrs[d][1]
            if 0 <= nx < w and 0 <= ny < h and mask[ny, nx]:
                back = (d + 4) % 8; cur = (nx, ny); found = True; break
        if not found or (cur == start and len(pts) > 2): break
        pts.append(cur)
    return np.array(pts, float)


def resample(pts, n):
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(np.vstack([pts, pts[:1]]), axis=0).T))]
    t = np.linspace(0, seg[-1], n, endpoint=False)
    loop = np.vstack([pts, pts[:1]])
    return np.c_[np.interp(t, seg, loop[:, 0]), np.interp(t, seg, loop[:, 1])]


meta = {}
for c in ["black", "sage"]:
    F = Image.open(f"{OUT}/tex_{c}_front.png"); B = Image.open(f"{OUT}/tex_{c}_back.png")
    Hc = max(F.height, B.height)
    F = F.resize((round(F.width * Hc / F.height), Hc), Image.LANCZOS)
    sB = Hc / B.height
    B = B.resize((round(B.width * sB), Hc), Image.LANCZOS)
    # room round the garment for the wrap-round band
    PAD = 30
    W = max(F.width, B.width) + 2 * PAD
    HT = Hc + 2 * PAD
    def place(im):
        canvas = Image.new("RGBA", (W, HT), (0, 0, 0, 0)); ox = (W - im.width) // 2; canvas.paste(im, (ox, PAD)); return canvas, ox
    Fc, fox = place(F)
    Bc, box_ = place(B)
    f = np.asarray(Fc).astype(float); b = np.asarray(Bc).astype(float)
    fm = f[..., 3] > 127; bm = b[..., 3] > 127
    # where both photos agree there is garment (in the front's view the back is mirrored left-right)
    U = fm & bm[:, ::-1]
    U = box_blur(U.astype(float), 2) > 0.5
    Ub = U[:, ::-1]

    # world scale: the garment (photo height) is 1.6 units tall
    PX = 1.6 / Hc
    # edge half-thickness (a sleeve is a tube, so the side is deep), extra depth inside, wrap band width (px)
    T, DEPTH, K = 0.15, 0.13, 24
    ZOFF = 0.012                         # lets the band dip just past the middle so the halves overlap
    ZMAX = T + DEPTH

    # the hood lies down behind the neck. Only the hood itself is reshaped (the narrow part above the
    # shoulders, centred), never the shoulders or body: there it gets thinner and sits further back,
    # fading smoothly to nothing at its edges and at the shoulder line.
    HOOD_BACK, HOOD_THIN = 0.0, 0.25
    widths = U.sum(axis=1)
    rows = np.where(widths > 0)[0]
    top_row = rows.min()
    shoulder = rows[np.argmax(widths[rows] > 0.78 * widths.max())]
    mid_hood = int(top_row + 0.6 * (shoulder - top_row))
    cols = np.where(U[mid_hood])[0]
    cx, hw = (cols.min() + cols.max()) / 2, (cols.max() - cols.min()) / 2      # hood centre and half-width
    def smooth(t):
        t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
    ty = smooth((shoulder - np.arange(HT)) / max(1, shoulder - mid_hood))[:, None]          # 0 at the shoulder line
    tx = smooth((hw * 1.1 - np.abs(np.arange(W) - cx)) / (hw * 0.45))[None, :]             # 0 outside the hood
    hood_w = ty * tx
    ZLO = -(ZOFF + HOOD_BACK)            # depth range covered by the encoding
    ZHI = ZMAX + HOOD_BACK

    # the gaps between each cuff and the hem: the wrap band would fill them flat. Find them (outline closed
    # by R px minus the outline, lower 40% only) so the band can sink into a shaded crease there instead.
    R = K + 6
    grown = U.copy()
    for _ in range(R): grown = grown | shift(grown, 1, 0) | shift(grown, -1, 0) | shift(grown, 0, 1) | shift(grown, 0, -1)
    notch = erode(grown, R) & ~U; notch[:int(HT * 0.6)] = False
    notch_w = np.clip(box_blur(notch.astype(float), 3) * 1.6, 0, 1)

    def side(arr, own, outline, toward_back, nw):
        # photo colours, taken from at least 6px inside its own edge (the rim still holds backdrop grey)
        rgb = bleed(arr[..., :3], erode(own, 6))
        fab = np.median(rgb[own], axis=0)
        printed = box_blur((np.abs(rgb - fab).sum(axis=2) > 120).astype(float), 3) > 0.02
        # print-free fabric: prints replaced by the fabric around them, then grown outward for the wrap band
        keep = (~printed) & erode(own, 6)
        plain = bleed(rgb * keep[..., None], keep, 90)
        plain = np.dstack([box_blur(plain[..., i], 4) for i in range(3)])
        inside = erode(outline, 1)
        out_rgb = np.where(inside[..., None], rgb, plain)

        # height: inside rises gently from the edge; outside, a quarter-round wrap down to the middle of the side
        dist = distance(outline)
        x = np.clip(dist / 70.0, 0, 1); base = 1 - (1 - x) ** 2
        lum = rgb.mean(axis=2)
        fill = box_blur(np.where(printed, np.median(lum[own & ~printed]), lum), 6)
        lum = np.where(printed, fill, lum)
        folds = (box_blur(lum, 2) - box_blur(lum, 14)) / 255.0
        zin = T + DEPTH * np.clip(base * 0.86 + np.clip(folds * 2.2, -0.14, 0.14) * np.clip(dist / 12, 0, 1), 0, 1)
        dout = dist_outside(outline, K + 3)
        zout = np.where(dout <= K, T * np.sqrt(np.clip(1 - (np.maximum(dout - 0.5, 0) / K) ** 2, 0, 1)), -ZOFF)
        z = np.where(outline, zin, zout)
        z = np.where(outline, z, z * (1 - nw) - ZOFF * nw)   # crease: the band dips to the middle of the side
        z = box_blur(z, 1)
        # hood: thinner, and shifted back (the front surface moves in, the back surface moves out)
        z = z * (1 - HOOD_THIN * hood_w) + toward_back * HOOD_BACK * hood_w
        out_rgb = np.where(outline[..., None], out_rgb, out_rgb * (1 - 0.6 * nw[..., None]))   # in shadow
        alpha_mask = outline | (dout <= K + 2) | (nw > 0)
        alpha = (box_blur(alpha_mask.astype(float), 1) * 255).astype(np.uint8)
        enc = np.clip((z - ZLO) / (ZHI - ZLO), 0, 1)
        return out_rgb, enc, alpha

    frgb, fdep, fa = side(f, fm, U, -1, notch_w)
    brgb, bdep, ba = side(b, bm, Ub, +1, notch_w[:, ::-1])

    # ---- the sleeve sparkles belong on the side of the sleeve (see the turned-sideways shot) ----
    # find them in the back photo: print pixels in the outer 45px of its right-hand edge (world -x side)
    bfab = np.median(b[..., :3][bm], axis=0)
    binkm = (np.abs(b[..., :3] - bfab).sum(axis=2) > 160) & bm
    cols_right = np.where(Ub.any(axis=0))[0].max()
    band_cols = slice(cols_right - 60, cols_right + 1)
    rows = binkm[:, band_cols].sum(axis=1)
    ink_rows = np.where(rows > 2)[0]
    clusters = []
    for r in ink_rows:
        if clusters and r - clusters[-1][1] <= 6: clusters[-1][1] = r
        else: clusters.append([r, r])
    clusters = [cl for cl in clusters if cl[1] - cl[0] > 12 and cl[0] > HT * 0.3]
    ink = np.median(b[..., :3][binkm], axis=0)
    print(c, "sleeve stars at rows", clusters, "ink", ink.astype(int))

    # remove those squashed edge copies from the back photo (replaced by plain fabric there)
    edge_zone = np.zeros_like(Ub); edge_zone[:, band_cols] = True
    soft_ink = (np.abs(b[..., :3] - bfab).sum(axis=2) > 70) & bm   # catches the stars' soft outlines too
    kill = box_blur((soft_ink & edge_zone).astype(float), 4) > 0.01
    plain_b = bleed(brgb * (~kill)[..., None], Ub & ~kill, 60)
    plain_b = np.dstack([box_blur(plain_b[..., i], 2) for i in range(3)])
    brgb = np.where(kill[..., None], plain_b, brgb)

    # draw each star as two halves: one in each half's wrap band on the world -x side, meeting at the side's middle
    def draw_half(rgb, outline, left_side):
        dout = dist_outside(outline, K + 3)
        xs = np.arange(rgb.shape[1])[None, :].repeat(rgb.shape[0], 0)
        half = (xs < W / 2) if left_side else (xs >= W / 2)
        band = (~outline) & (dout <= K) & half
        # true distance along the curved side from its middle (the wrap is a quarter-ellipse:
        # sideways K px, front-to-back T), so the star keeps its shape instead of bunching up
        psi = np.linspace(0, np.pi / 2, 400)
        speed = np.sqrt((K * PX * np.cos(psi)) ** 2 + (T * np.sin(psi)) ** 2)
        arc_from_edge = np.r_[0, np.cumsum((speed[1:] + speed[:-1]) / 2 * np.diff(psi))]
        arc_mid = arc_from_edge[-1] - arc_from_edge          # distance to the side's middle
        d_of_psi = K * np.sin(psi)                           # px out from the photo edge
        s_side = np.interp(np.clip(dout - 0.5, 0, K), d_of_psi, arc_mid)
        out = rgb.copy()
        for top, bot in clusters:
            cy = (top + bot) / 2
            half_h = (bot - top) / 2 * 1.1 * PX              # world units
            half_w = half_h * 0.62                            # the sparkle is taller than wide
            h = s_side / half_w
            v = (np.arange(rgb.shape[0])[:, None] - cy) * PX / half_h
            # four-point sparkle with curved-in sides (an astroid)
            inside = band & ((np.abs(h) ** (2 / 3) + np.abs(v) ** (2 / 3)) <= 1)
            soft = box_blur(inside.astype(float), 1)
            out = out * (1 - soft[..., None]) + ink * soft[..., None]
        return out
    # the sparkles are drawn by the viewer as decals on the curved side (sharp at any size);
    # here we only say where: centre height, size, and the side's middle (x) at that height
    stars = []
    for top, bot in clusters:
        cy = (top + bot) / 2
        row = U[int(cy)]
        left = np.where(row)[0].min()
        stars.append({"y": round((HT / 2 - cy) * PX, 4), "h": round((bot - top) * 1.1 * PX, 4),
                      "x": round((left - K - W / 2) * PX, 4)})
    Image.fromarray(np.dstack([frgb.astype(np.uint8), fa]), "RGBA").save(f"{OUT}/s_tex_{c}_front.png", optimize=True)
    Image.fromarray(np.dstack([brgb.astype(np.uint8), ba]), "RGBA").save(f"{OUT}/s_tex_{c}_back.png", optimize=True)
    def save16(d, path):
        v = np.round(d * 65535).astype(np.uint32)
        Image.fromarray(np.dstack([(v >> 8), (v & 255), np.zeros_like(v)]).astype(np.uint8), "RGB").save(path, optimize=True)
    save16(fdep, f"{OUT}/s_depth_{c}_front.png")
    save16(bdep, f"{OUT}/s_depth_{c}_back.png")

    # the name area, moved into the shared back frame
    n = old[f"{c}_back"]["name"]
    name = {"x": (box_ + n["x"] * B.width) / W, "y": (PAD + n["y"] * Hc) / HT, "h": n["h"] * Hc / HT, "maxw": n["maxw"] * B.width / W}
    meta[c] = {"w": W, "h": HT, "px": PX, "zscale": ZHI - ZLO, "zoff": -ZLO, "name": name,
               "stars": stars,
               # where the hood is: it folds back at the neckline (pivot) and drapes behind (viewer)
               "hood": {"pivotY": round((HT / 2 - (shoulder - 0.12 * (shoulder - top_row))) * PX, 4),
                        "topY": round((HT / 2 - top_row) * PX, 4),
                        "cx": round((cx - W / 2) * PX, 4), "hw": round(hw * PX, 4)},
               # world x of the side's middle (left side) for every pixel row, so decals can follow it
               "sideX": [round((np.where(U[r])[0].min() - K - W / 2) * PX, 4) if U[r].any() else None for r in range(HT)],
               # and the right side (world +x, the wearer's left arm), where the sleeve stars go
               "sideXR": [round((np.where(U[r])[0].max() + K - W / 2) * PX, 4) if U[r].any() else None for r in range(HT)], "ink": "#%02x%02x%02x" % tuple(int(v) for v in ink), "sideT": T, "sideK": K * PX}
    print(c, W, HT)

json.dump(meta, open(f"{OUT}/s_meta.json", "w"))
