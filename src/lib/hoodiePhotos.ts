// Real product photos of the winter hoodies (cut from the design sheets, background removed,
// "YOUR TEXT" taken off the back so the student's own name prints there instead).
// Each image is a 750 x 800 transparent WebP: the same 15:16 box as the garment stage.
import blackBack from '../assets/hoodies/black-back.webp'
import blackFront from '../assets/hoodies/black-front.webp'
import greenBack from '../assets/hoodies/green-back.webp'
import greenFront from '../assets/hoodies/green-front.webp'
import navyBack from '../assets/hoodies/navy-back.webp'
import navyFront from '../assets/hoodies/navy-front.webp'
import plumBack from '../assets/hoodies/plum-back.webp'
import plumFront from '../assets/hoodies/plum-front.webp'

export interface HoodiePhoto {
  front: string
  back: string
  /** fabric colour, for the swatch */
  fabric: string
  /** print colour, for the name */
  ink: string
  /** where "YOUR TEXT" sat on the back, in % of the image (centre x, centre y, cap height); none = plain back */
  name?: { x: number; y: number; h: number }
}

const PHOTOS = {
  black: { front: blackFront, back: blackBack, fabric: '#1b1b1c', ink: '#a8a0cf', name: { x: 49.4, y: 47.8, h: 2.7 } },
  green: { front: greenFront, back: greenBack, fabric: '#7b8676', ink: '#e3e2d2', name: { x: 49.45, y: 47.7, h: 2.7 } },
  // the navy one is a quarter-zip: embroidered MDI GURGAON and 1972, nothing on the back
  navy: { front: navyFront, back: navyBack, fabric: '#14242f', ink: '#e4e6ea' },
  plum: { front: plumFront, back: plumBack, fabric: '#7c4062', ink: '#dca595', name: { x: 52.1, y: 48.5, h: 2.75 } },
} satisfies Record<string, HoodiePhoto>

/** The photo set for a product colour as MART names it ("Black", "Sage Green", "Navy Blue", "Plum"...). */
export function hoodiePhoto(colour: string): HoodiePhoto | null {
  const c = colour.trim().toLowerCase()
  if (/black/.test(c)) return PHOTOS.black
  if (/green|sage|olive|mint/.test(c)) return PHOTOS.green
  if (/navy|blue/.test(c)) return PHOTOS.navy
  if (/plum|purple|wine|berry|magenta|mauve|violet|maroon/.test(c)) return PHOTOS.plum
  return null
}
