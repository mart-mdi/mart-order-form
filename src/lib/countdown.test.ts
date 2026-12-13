import { describe, expect, it } from 'vitest'
import { deadlineText, fromLocalInput, timeLeft, toLocalInput } from './countdown'

describe('timeLeft', () => {
  const now = Date.parse('2026-12-13T12:00:00Z')
  it('splits the time left into days, hours, minutes and seconds', () => {
    expect(timeLeft('2026-12-16T15:04:05Z', now)).toEqual({ days: 3, hours: 3, minutes: 4, seconds: 5 })
    expect(timeLeft('2026-12-13T12:00:01Z', now)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 1 })
  })
  it('reads a deadline with an India time offset', () => {
    expect(timeLeft('2026-12-13T18:30:00+05:30', now)).toEqual({ days: 0, hours: 1, minutes: 0, seconds: 0 })
  })
  it('is null with no deadline, an unreadable one, or once it has passed', () => {
    expect(timeLeft(null, now)).toBeNull()
    expect(timeLeft(undefined, now)).toBeNull()
    expect(timeLeft('soon', now)).toBeNull()
    expect(timeLeft('2026-12-13T12:00:00Z', now)).toBeNull()
    expect(timeLeft('2026-12-12T12:00:00Z', now)).toBeNull()
  })
})

describe('deadline in words and the admin date box', () => {
  it('says the deadline in India time', () => {
    expect(deadlineText('2026-12-20T12:30:00Z')).toMatch(/Sun.*20 Dec.*6:00\s?pm/i)
  })
  it('reads and fills the date box in India time, on any computer', () => {
    expect(fromLocalInput('2026-12-20T18:00')).toBe('2026-12-20T12:30:00.000Z')
    expect(toLocalInput('2026-12-20T12:30:00Z')).toBe('2026-12-20T18:00')
    expect(toLocalInput('2026-12-20T18:00:00+05:30')).toBe('2026-12-20T18:00')
    expect(fromLocalInput('tomorrow')).toBeNull()
  })
  it('round-trips the date box value', () => {
    const iso = fromLocalInput('2026-12-20T18:00')!
    expect(toLocalInput(iso)).toBe('2026-12-20T18:00')
    expect(fromLocalInput('')).toBeNull()
    expect(toLocalInput(null)).toBe('')
  })
})
