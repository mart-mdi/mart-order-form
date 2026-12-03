// Real product photos of the winter hoodies (cut from the design sheets, background removed,
// "YOUR TEXT" taken off the back so the student's own name prints there instead).
// Each image is a 750 x 800 transparent WebP: the same 15:16 box as the garment stage.
import blackBack from '../assets/hoodies/black-back.webp'
import blackFront from '../assets/hoodies/black-front.webp'
import blackFront26 from '../assets/hoodies/black-front-26.webp'
import blackFront28 from '../assets/hoodies/black-front-28.webp'
import greenBack from '../assets/hoodies/green-back.webp'
import greenFront from '../assets/hoodies/green-front.webp'
import greenFront26 from '../assets/hoodies/green-front-26.webp'
import greenFront28 from '../assets/hoodies/green-front-28.webp'
import navyBack from '../assets/hoodies/navy-back.webp'
import navyFront from '../assets/hoodies/navy-front.webp'
import plumBack from '../assets/hoodies/plum-back.webp'
import plumFront from '../assets/hoodies/plum-front.webp'
import plumFront26 from '../assets/hoodies/plum-front-26.webp'
import plumFront28 from '../assets/hoodies/plum-front-28.webp'

export interface HoodiePhoto {
  /** the front as photographed ("Batch of 2027" where there is a batch print) */
  front: string
  /** "Batch of 20XX" printed on the front: the same front for other years, keyed by XX (the photo is 27) */
  years?: Record<string, string>
  back: string
  /** fabric colour, for the swatch */
  fabric: string
  /** print colour, for the name */
  ink: string
  /** where "YOUR TEXT" sat on the back, in % of the image (centre x, centre y, cap height); none = plain back */
  name?: { x: number; y: number; h: number }
}

const PHOTOS = {
  black: { front: blackFront, years: { '26': blackFront26, '27': blackFront, '28': blackFront28 }, back: blackBack, fabric: '#1b1b1c', ink: '#a8a0cf', name: { x: 49.4, y: 47.8, h: 2.7 } },
  green: { front: greenFront, years: { '26': greenFront26, '27': greenFront, '28': greenFront28 }, back: greenBack, fabric: '#7b8676', ink: '#e3e2d2', name: { x: 49.45, y: 47.7, h: 2.7 } },
  // the navy one is a quarter-zip: embroidered MDI GURGAON and 1972, no batch year, nothing on the back
  navy: { front: navyFront, back: navyBack, fabric: '#14242f', ink: '#e4e6ea' },
  plum: { front: plumFront, years: { '26': plumFront26, '27': plumFront, '28': plumFront28 }, back: plumBack, fabric: '#7c4062', ink: '#dca595', name: { x: 52.1, y: 48.5, h: 2.75 } },
} satisfies Record<string, HoodiePhoto>

/** The photo set for a product colour as MART names it ("Black", "Sage Green", "Navy", "Plum"...). */
export function hoodiePhoto(colour: string): HoodiePhoto | null {
  const c = colour.trim().toLowerCase()
  if (/black/.test(c)) return PHOTOS.black
  if (/green|sage|olive|mint/.test(c)) return PHOTOS.green
  if (/navy|blue/.test(c)) return PHOTOS.navy
  if (/plum|purple|wine|berry|magenta|mauve|violet|maroon/.test(c)) return PHOTOS.plum
  return null
}

/** "PG'26" -> "28": the PG batch that joined in 20NN graduates two years later, the year the front prints. */
export function gradYear(batch: string): string | null {
  const nn = batch.match(/(\d{2})\D*$/)?.[1]
  return nn ? String((Number(nn) + 2) % 100).padStart(2, '0') : null
}

/** The front for this batch: "Batch of 2026 / 2027 / 2028"; the photographed one for any other year. */
export function hoodieFront(ph: HoodiePhoto, batch: string): string {
  const y = gradYear(batch)
  return (y && ph.years?.[y]) || ph.front
}
