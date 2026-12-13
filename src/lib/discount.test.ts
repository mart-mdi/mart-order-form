import { describe, expect, it } from 'vitest'
import { discountedPrice, parseEmails } from './discount'

describe('discountedPrice (same as public.form_price)', () => {
  it('takes the percentage off and rounds up to the next 10 rupees', () => {
    expect(discountedPrice(1199, 10)).toBe(1080)
    expect(discountedPrice(1299, 10)).toBe(1180)
    expect(discountedPrice(699, 10)).toBe(640)
    expect(discountedPrice(1049, 10)).toBe(960)
    expect(discountedPrice(699, 20)).toBe(560)
    expect(discountedPrice(1000, 10)).toBe(900)
  })
  it('no discount keeps the price', () => {
    expect(discountedPrice(1199, 0)).toBe(1199)
    expect(discountedPrice(0, 10)).toBe(0)
  })
})

describe('parseEmails', () => {
  it('reads one per line, or comma / space separated, without repeats or blanks', () => {
    expect(parseEmails(' A@mdi.ac.in\n\nb@mdi.ac.in, c@mdi.ac.in;a@MDI.ac.in  ')).toEqual(['a@mdi.ac.in', 'b@mdi.ac.in', 'c@mdi.ac.in'])
    expect(parseEmails('   ')).toEqual([])
  })
})
