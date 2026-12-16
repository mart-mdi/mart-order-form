# 3D hoodie: how the model is built

The 3D hoodie on the order form is not a modelled mesh. `public/hoodie3d/index.html` (three.js)
bends a front photo and a back photo of the hoodie into a 3D shape, using a depth map for each side.
This folder holds the source photos and the two scripts that make those textures and depth maps.

## What's where

| Path | What it is |
|---|---|
| `tools/hoodie3d/raw_<colour>_<side>.png` | Source product photos (black and sage, front and back) |
| `tools/hoodie3d/prep.py` | Cuts out the background, blanks "YOUR TEXT" on the back, makes a rough depth map. Writes `tex_*`, `depth_*`, `meta.json` |
| `tools/hoodie3d/zip.py` | The zip hoodie: draws the zipper and pockets on the black, sage and plum fronts (every year version). Writes `s_tex_<c>_zip_front*.png` into `public/hoodie3d/`; `s_meta.json`'s `black_zip` / `sage_zip` / `plum_zip` entries borrow everything else from the pullover |
| `tools/hoodie3d/stitch.py` | Puts front and back on one shared outline so they join at the sides, finds the cuffs, makes the final depth. Writes `s_tex_*`, `s_depth_*`, `s_meta.json` |
| `public/hoodie3d/` | What the site serves: the viewer, three.js, and the `s_*` files |
| `public/hoodie3d/index.html` | The viewer: shape (hood, sleeves, cuffs), lighting, colour change, name and batch year |

## Rebuild black and sage

Needs Python 3 with `numpy` and `Pillow` (`pip install numpy pillow`).

```sh
cd tools/hoodie3d
python prep.py .
python stitch.py .
```

Then copy the `s_tex_*.png` and `s_depth_*.png` files into `public/hoodie3d/`. Running these
scripts on the files in this folder gives exactly what is in `public/hoodie3d/` (checked
2026-12-10, pixel for pixel).

**Don't overwrite `public/hoodie3d/s_meta.json`.** It also holds plum and navy, which these
scripts don't make. Copy only the `black` and `sage` entries across:

```sh
python -c "import json; p='../../public/hoodie3d/s_meta.json'; m=json.load(open(p)); m.update(json.load(open('s_meta.json'))); json.dump(m, open(p,'w'))"
```

When any file in `public/hoodie3d/` changes, bump `const V = '…'` near the top of
`public/hoodie3d/index.html` so browsers fetch the new files instead of cached ones.

## Not built here

- **Plum, navy, and the 2026 / 2028 fronts** (`s_tex_*_front_26.png`, `_28.png`) came in MART PRs
  #1 to #3. Their source photos and scripts aren't in this repo. Ask whoever made them to add the
  sources here too.
- **Adding a colour:** put `raw_<colour>_front.png` and `raw_<colour>_back.png` here (plain
  background, hoodie filling most of the frame), add the colour to `COLOURS` in `prep.py`, run
  both scripts, then add the colour to the viewer and to `hoodieColour()` in
  `src/components/ShirtStage.tsx`.
