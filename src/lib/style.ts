// Hoodie styles. A product's style comes from its name in MART Orders: "Quarter Zip Navy" is the quarter-zip,
// "Zip Hoodie Black" the full zip, anything else the pullover. The navy hoodie is always the quarter-zip
// (it's the only quarter-zip made, and its 3D model is one).
import type { FormProduct } from './types'

export type Style = 'No zipper' | 'Zipper' | 'Quarter zip'
export const STYLES: readonly Style[] = ['No zipper', 'Zipper', 'Quarter zip']

export function styleOf(p: Pick<FormProduct, 'name' | 'colour'>): Style {
  if (/quarter|1\/4|¼/i.test(p.name) || /navy/i.test(p.colour)) return 'Quarter zip'
  if (/zip/i.test(p.name)) return 'Zipper'
  return 'No zipper'
}

/** the styles on sale, in the usual order; one style or none means no Style step */
export const stylesOn = (products: readonly Pick<FormProduct, 'name' | 'colour'>[]): Style[] =>
  STYLES.filter((s) => products.some((p) => styleOf(p) === s))

/** "1 option available in this style" */
export const optionsNote = (n: number) => `${n} ${n === 1 ? 'option' : 'options'} available in this style`
