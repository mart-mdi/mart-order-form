import { describe, expect, it } from 'vitest'
import { discountedPrice, parseEmails, pricesWithDiscount } from './discount'

describe('discountedPrice (same as public.form_price)', () => {
  it('takes the percentage off and rounds up to the next 20 rupees', () => {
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

describe('pricesWithDiscount (same as submit_order)', () => {
  it('5 items, discount on 2: two at the member price, the rest in full', () => {
    expect(pricesWithDiscount([1299, 1299, 1299, 1299, 1299], [1180, 1180, 1180, 1180, 1180], 2)).toEqual([1180, 1180, 1299, 1299, 1299])
  })
  it('the biggest discount first, then the earliest', () => {
    expect(pricesWithDiscount([699, 699, 1299], [640, 640, 1180], 2)).toEqual([640, 699, 1180])
  })
  it('fewer items than the discount covers: all at the member price; 0 = none', () => {
    expect(pricesWithDiscount([1299], [1180], 2)).toEqual([1180])
    expect(pricesWithDiscount([1299, 699], [1180, 640], 0)).toEqual([1299, 699])
  })
})

describe('parseEmails', () => {
  it('reads one per line, or comma / space separated, without repeats or blanks', () => {
    expect(parseEmails(' A@mdi.ac.in\n\nb@mdi.ac.in, c@mdi.ac.in;a@MDI.ac.in  ')).toEqual(['a@mdi.ac.in', 'b@mdi.ac.in', 'c@mdi.ac.in'])
    expect(parseEmails('   ')).toEqual([])
  })
})
