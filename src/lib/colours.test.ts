import { describe, expect, it } from 'vitest'
import { swatch } from './colours'

describe('swatch', () => {
  it('knows sage under any name the round uses', () => {
    expect(swatch('Sage').base).toBe('#7d8576')
    expect(swatch(' Sage Green ').base).toBe('#7d8576')
  })
})
