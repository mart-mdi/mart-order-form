import { describe, expect, it } from 'vitest'
import { optionsNote, styleOf, stylesOn } from './style'

const p = (name: string, colour: string) => ({ name, colour })

describe('styleOf', () => {
  it('reads the style from the product name', () => {
    expect(styleOf(p('Winter Hoodie Black', 'Black'))).toBe('No zipper')
    expect(styleOf(p('Zip Hoodie Black', 'Black'))).toBe('Zipper')
    expect(styleOf(p('Zipper Hoodie Sage', 'Sage'))).toBe('Zipper')
    expect(styleOf(p('Quarter Zip Navy', 'Navy'))).toBe('Quarter zip')
  })
  it('treats navy as the quarter-zip whatever its name', () => {
    expect(styleOf(p('Winter Hoodie Navy', 'Navy'))).toBe('Quarter zip')
  })
})

describe('stylesOn', () => {
  it('lists the styles on sale in order', () => {
    expect(stylesOn([p('Quarter Zip Navy', 'Navy'), p('Hoodie Black', 'Black'), p('Zip Hoodie Sage', 'Sage')])).toEqual(['No zipper', 'Zipper', 'Quarter zip'])
    expect(stylesOn([p('Hoodie Black', 'Black'), p('Hoodie Sage', 'Sage')])).toEqual(['No zipper'])
  })
})

it('optionsNote', () => {
  expect(optionsNote(1)).toBe('1 option available in this style')
  expect(optionsNote(2)).toBe('2 options available in this style')
})
