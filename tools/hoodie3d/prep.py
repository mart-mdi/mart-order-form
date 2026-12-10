# Turns the flat product shots into what the viewer needs, per colour and side:
#   tex_<c>_<s>.png   the photo, background cut out (alpha), "YOUR TEXT" blanked on the back
#   depth_<c>_<s>.png how far each pixel stands out (white = most), from the silhouette plus fold shading
# and meta.json with sizes and where the name goes. Runs locally; no network.
import json, sys
import numpy as np
from PIL import Image

OUT = sys.argv[1]
COLOURS = ["black", "sage"]
SIDES = ["front", "back"]


def shift(m, dy, dx):
    o = np.zeros_like(m)
    h, w = m.shape[:2]
    o[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return o


def box_blur(a, r):
    # separable box blur via cumulative sums, edge-padded
    p = np.pad(a, r, mode="edge")
    c = p.cumsum(0); c = np.vstack([np.zeros((1, c.shape[1])), c]); a1 = (c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)
    c = a1.cumsum(1); c = np.hstack([np.zeros((c.shape[0], 1)), c]); return (c[:, 2 * r + 1:] - c[:, :-2 * r - 1]) / (2 * r + 1)


def cutout(rgb):
    a = rgb.astype(float)
    h, w, _ = a.shape
    # background colour, estimated per row from the left and right edges (the studio backdrop is a soft gradient)
    edge = np.concatenate([a[:, :6], a[:, -6:]], axis=1).mean(axis=1)  # h x 3
    dist = np.sqrt(((a - edge[:, None, :]) ** 2).sum(axis=2))
    # the composite's white gutters count as background too
    # plus any neutral light grey (the backdrop has bands of different greys); cream prints are warmer, so they stay
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    neutral = (a.min(axis=2) > 170) & (a.max(axis=2) - a.min(axis=2) < 16) & (b >= r - 3)
    near_bg = (dist < 22) | neutral
    # flood fill the background from the border, so pale prints inside the garment are not removed
    bg = np.zeros((h, w), bool)
    bg[0, :] = near_bg[0, :]; bg[-1, :] = near_bg[-1, :]; bg[:, 0] = near_bg[:, 0]; bg[:, -1] = near_bg[:, -1]
    while True:
        grown = bg | shift(bg, 1, 0) | shift(bg, -1, 0) | shift(bg, 0, 1) | shift(bg, 0, -1)
        grown &= near_bg
        if (grown == bg).all():
            break
        bg = grown
    fg = ~bg
    # drop specks: keep pixels with enough foreground around them
    fg = box_blur(fg.astype(float), 2) > 0.5
    return fg


def distance(fg, cap=90):
    # chamfer-ish distance to the edge by repeated erosion
    d = np.zeros(fg.shape, float)
    cur = fg.copy()
    for i in range(cap):
        if not cur.any():
            break
        d += cur
        cur = cur & shift(cur, 1, 0) & shift(cur, -1, 0) & shift(cur, 0, 1) & shift(cur, 0, -1)
    return d


meta = {}
for c in COLOURS:
    for s in SIDES:
        im = Image.open(f"{OUT}/raw_{c}_{s}.png").convert("RGB")
        rgb = np.asarray(im)
        fg = cutout(rgb)
        ys, xs = np.where(fg)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        rgb = rgb[y0:y1, x0:x1].copy()
        fg = fg[y0:y1, x0:x1]
        h, w = fg.shape

        entry = {"w": int(w), "h": int(h)}
        if s == "back":
            # find the "YOUR TEXT" line: the band of print-coloured pixels below the wordmark, centred
            lum = rgb.mean(axis=2)
            fab = np.median(rgb[fg].reshape(-1, 3), axis=0)
            ink = np.abs(rgb.astype(float) - fab).sum(axis=2) > 120
            rows = ink[:, int(w * 0.3):int(w * 0.7)].mean(axis=1)
            # wordmark sits around 35-45% height; the name line is the next ink band below it
            bands, inb = [], False
            for y in range(int(h * 0.3), int(h * 0.65)):
                if rows[y] > 0.02 and not inb:
                    start, inb = y, True
                elif rows[y] <= 0.02 and inb:
                    bands.append((start, y)); inb = False
            name_band = max(bands, key=lambda b: b[0]) if bands else (int(h * 0.48), int(h * 0.52))
            by0, by1 = name_band[0] - 3, name_band[1] + 3
            cols = np.where(ink[by0:by1].any(axis=0))[0]
            cols = cols[(cols > w * 0.25) & (cols < w * 0.75)]
            bx0, bx1 = int(cols.min()) - 4, int(cols.max()) + 5
            # blank it: per column, blend the fabric just above into the fabric just below
            top, bot = rgb[by0 - 2].astype(float), rgb[by1 + 2].astype(float)
            for i, y in enumerate(range(by0, by1)):
                t = (i + 0.5) / (by1 - by0)
                rgb[y, bx0:bx1] = (top[bx0:bx1] * (1 - t) + bot[bx0:bx1] * t).astype(np.uint8)
            entry["name"] = {"x": (bx0 + bx1) / 2 / w, "y": (by0 + by1) / 2 / h, "h": (by1 - by0) / h, "maxw": (bx1 - bx0) * 1.4 / w}

        # depth: a rounded "inflated" profile from the silhouette, plus the photo's own fold shading
        dist = distance(fg)
        D = 55.0
        base = np.sqrt(np.clip(1 - (1 - np.clip(dist / D, 0, 1)) ** 2, 0, 1))
        lum = rgb.mean(axis=2)
        # fold shading from the fabric only: prints are flat, so their pixels take the surrounding fabric value
        fab = np.median(rgb[fg].reshape(-1, 3), axis=0)
        printed = box_blur((np.abs(rgb.astype(float) - fab).sum(axis=2) > 120).astype(float), 3) > 0.02
        fill = box_blur(np.where(printed, np.nan_to_num(np.median(lum[fg & ~printed])), lum), 6)
        lum = np.where(printed, fill, lum)
        folds = (box_blur(lum, 2) - box_blur(lum, 14)) / 255.0
        depth = base * 0.86 + np.clip(folds * 2.2, -0.14, 0.14) * np.clip(dist / 12, 0, 1)
        depth = np.clip(box_blur(depth, 1), 0, 1) * fg

        # edge pixels still hold some of the grey backdrop, and the turning sides stretch them into
        # white streaks: refill a 4px rim (and everything outside) with the garment's own colour,
        # grown outward from the clean interior, then trim the outline by a pixel
        core = fg.copy()
        for _ in range(4):
            core = core & shift(core, 1, 0) & shift(core, -1, 0) & shift(core, 0, 1) & shift(core, 0, -1)
        col = rgb.astype(float) * core[..., None]
        have = core.astype(float)
        for _ in range(40):
            nb = sum(shift(col, dy, dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            nh = sum(shift(have, dy, dx) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            grow = (have == 0) & (nh > 0)
            col[grow] = nb[grow] / nh[grow][:, None]
            have = np.where(grow, 1.0, have)
        rgb = np.where(core[..., None], rgb, np.clip(col, 0, 255)).astype(np.uint8)
        inner = fg & shift(fg, 1, 0) & shift(fg, -1, 0) & shift(fg, 0, 1) & shift(fg, 0, -1)
        rgba = np.dstack([rgb, (box_blur(inner.astype(float), 1) * 255).astype(np.uint8)])
        Image.fromarray(rgba, "RGBA").save(f"{OUT}/tex_{c}_{s}.png", optimize=True)
        Image.fromarray((depth * 255).astype(np.uint8), "L").save(f"{OUT}/depth_{c}_{s}.png", optimize=True)
        meta[f"{c}_{s}"] = entry
        print(c, s, entry)

json.dump(meta, open(f"{OUT}/meta.json", "w"), indent=1)
