/**
 * The hoodie's front photo for a batch, as the 3D viewer shows it (public/hoodie3d/index.html does the
 * same): 2027 is the photo itself, 2026/2028 and No batch have their own photo, and any other year
 * draws its last two digits on the "Batch of 20" photo, in the print's font (digits.png) and ink.
 */
const DIR = `${import.meta.env.BASE_URL}hoodie3d/`
const V = '30'
type YY = { ink: string; h: number; zw: number; cy: number; cx: [number, number]; digits: [number, number, number, number][]; zero: [number, number] }

/** a ready file for this colour and year, or null when the year has to be drawn */
export function hoodieFrontFile(colour: string, year: string): string | null {
  if (colour === 'navy' || year === '27') return `${DIR}s_tex_${colour}_front.png?v=${V}`
  if (year === 'none' || year === '26' || year === '28') return `${DIR}s_tex_${colour}_front_${year}.png?v=${V}`
  return null
}

let meta: Promise<Record<string, { yy?: YY; base?: string }>> | null = null
const drawn = new Map<string, Promise<string>>()
const img = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = rej
    i.src = src
  })

/** the front with the year drawn on it, as a data URL (cached per colour and year) */
export function drawHoodieFront(colour: string, year: string): Promise<string> {
  const key = colour + year
  let p = drawn.get(key)
  if (!p) {
    meta ??= fetch(`${DIR}s_meta.json?v=${V}`).then((r) => r.json())
    p = Promise.all([meta, img(`${DIR}s_tex_${colour}_front_20.png?v=${V}`), img(`${DIR}digits.png?v=${V}`)]).then(([m, base, dg]) => {
      const yy = m[colour]?.yy ?? m[m[colour]?.base ?? '']?.yy   // a zip hoodie uses its pullover's layout
      if (!yy) throw new Error('no year layout for ' + colour)
      const c = document.createElement('canvas')
      c.width = base.width
      c.height = base.height
      const g = c.getContext('2d')!
      g.drawImage(base, 0, 0)
      const sxk = yy.zw / yy.zero[0], syk = yy.h / yy.zero[1]
      const w2 = yy.digits[2][2] * sxk, w7 = yy.digits[7][2] * sxk
      const gap = yy.cx[1] - w7 / 2 - (yy.cx[0] + w2 / 2)
      let x = yy.cx[0] - w2 / 2
      for (const ch of year) {
        const [sx, sy, sw, sh] = yy.digits[+ch], dw = sw * sxk, dh = sh * syk
        const t = document.createElement('canvas')
        t.width = Math.ceil(dw)
        t.height = Math.ceil(dh)
        const tg = t.getContext('2d')!
        tg.drawImage(dg, sx, sy, sw, sh, 0, 0, dw, dh)
        tg.globalCompositeOperation = 'source-in'
        tg.fillStyle = yy.ink
        tg.fillRect(0, 0, t.width, t.height)
        g.globalAlpha = 0.97
        g.drawImage(t, x, yy.cy - dh / 2)
        g.globalAlpha = 1
        x += dw + gap
      }
      return c.toDataURL('image/png')
    })
    p.catch(() => drawn.delete(key))
    drawn.set(key, p)
  }
  return p
}
