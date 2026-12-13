import { useEffect, useState } from 'react'
import { deadlineText, timeLeft } from '../lib/countdown'

const pad = (n: number) => String(n).padStart(2, '0')

/** Live countdown to the order deadline; nothing when there is none or it has passed. */
export default function Countdown({ closesAt }: { closesAt: string | null | undefined }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!closesAt) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [closesAt])
  const left = timeLeft(closesAt, now)
  if (!left || !closesAt) return null
  // long labels on laptops, one letter on phones (where it's a single line)
  const units: [number, string, string][] = [[left.days, left.days === 1 ? 'Day' : 'Days', 'd'], [left.hours, 'Hrs', 'h'], [left.minutes, 'Min', 'm'], [left.seconds, 'Sec', 's']]
  return (
    <div className="cz-count" role="timer" aria-label={`Orders close ${deadlineText(closesAt)}`} title={`Orders close ${deadlineText(closesAt)}`}>
      <span className="cz-count-h">Orders close in</span>
      <span className="cz-count-units" aria-hidden="true">
        {units.map(([n, label, short]) => (
          <span key={short} className="cz-count-u"><b>{pad(n)}</b><small className="long">{label}</small><small className="short">{short}</small></span>
        ))}
      </span>
    </div>
  )
}
