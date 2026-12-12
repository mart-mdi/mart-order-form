import { describe, expect, it } from 'vitest'
import { clampBox, startBox } from './crop'

describe('clampBox', () => {
  it('keeps the square inside the image', () => {
    expect(clampBox({ x: -10, y: 900, size: 300 }, 1000, 1000)).toEqual({ x: 0, y: 700, size: 300 })
  })
  it('never grows past the short side or shrinks below 40 px', () => {
    expect(clampBox({ x: 0, y: 0, size: 5000 }, 1080, 2400).size).toBe(1080)
    expect(clampBox({ x: 0, y: 0, size: 3 }, 1080, 2400).size).toBe(40)
    expect(clampBox({ x: 0, y: 0, size: 3 }, 20, 30).size).toBe(20)
  })
})

describe('startBox', () => {
  it('is centred, 80% of the short side', () => {
    expect(startBox(1080, 2400)).toEqual({ x: 108, y: 768, size: 864 })
    // a square QR image starts whole, so its edges and quiet zone aren't cut off
    expect(startBox(540, 540)).toEqual({ x: 0, y: 0, size: 540 })
    expect(startBox(770, 760)).toEqual({ x: 5, y: 0, size: 760 })
  })
})
