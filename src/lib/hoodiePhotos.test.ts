import { describe, expect, it } from 'vitest'
import { gradYear, hoodieFront, hoodiePhoto } from './hoodiePhotos'

describe('hoodie front batch year', () => {
  it('PG batch graduates two years later', () => {
    expect(gradYear("PG'24")).toBe('26')
    expect(gradYear("PG'25")).toBe('27')
    expect(gradYear("PG'26")).toBe('28')
    expect(gradYear('')).toBeNull()
  })
  it('picks the matching front; navy has no year print', () => {
    const black = hoodiePhoto('Black')!
    expect(hoodieFront(black, "PG'26")).toBe(black.years!['28'])
    expect(hoodieFront(black, "PG'25")).toBe(black.front)
    const navy = hoodiePhoto('Navy')!
    expect(navy.years).toBeUndefined()
    expect(hoodieFront(navy, "PG'26")).toBe(navy.front)
  })
})
