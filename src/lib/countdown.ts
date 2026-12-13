// The order deadline countdown beside the garment (form_rounds.closes_at, set in Admin).

export interface TimeLeft {
  days: number
  hours: number
  minutes: number
  seconds: number
}

/** Time left until the deadline; null when there is none, it can't be read, or it has passed. */
export function timeLeft(closesAt: string | null | undefined, now: number): TimeLeft | null {
  if (!closesAt) return null
  const end = Date.parse(closesAt)
  if (Number.isNaN(end)) return null
  const total = Math.floor((end - now) / 1000)
  if (total <= 0) return null
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  }
}

/** "Sat 20 Dec, 6:00 pm" in India time, for the deadline in words */
export function deadlineText(closesAt: string): string {
  return new Date(closesAt).toLocaleString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  })
}

/** ISO time -> the value of an <input type="datetime-local">, in India time (whatever the computer's zone) */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return ''
  // India has no daylight saving: always UTC+05:30
  return new Date(t + 330 * 60e3).toISOString().slice(0, 16)
}

/** <input type="datetime-local"> value, read as India time -> ISO time; null when empty or unreadable */
export function fromLocalInput(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null
  const t = Date.parse(`${v}:00+05:30`)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}
