import type { PaymentQr } from './types'

export interface UpiButton {
  label: string
  href: string
}

/** "MART <roll no>": letters, digits and spaces only, at most 30 characters */
export function upiNote(rollNo: string): string {
  return `MART ${rollNo}`.replace(/[^A-Za-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30).trim()
}

/**
 * Pay-by-link buttons for the live QR. Android gets one upi:// link (the system shows a "Pay with…"
 * chooser); iPhones don't handle upi:// reliably, so they get one link per app. Desktop gets none.
 */
export function upiButtons(qr: PaymentQr | null, totalInr: number, rollNo: string, userAgent: string): UpiButton[] {
  if (!qr?.upi_id) return []
  const e = encodeURIComponent
  const q = `pa=${e(qr.upi_id)}&pn=${e(qr.payee_name)}&am=${totalInr.toFixed(2)}&cu=INR&tn=${e(upiNote(rollNo))}`
  if (/Android/i.test(userAgent)) return [{ label: 'Pay with UPI app', href: `upi://pay?${q}` }]
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return [
      { label: 'Google Pay', href: `gpay://upi/pay?${q}` },
      { label: 'PhonePe', href: `phonepe://pay?${q}` },
      { label: 'Paytm', href: `paytmmp://pay?${q}` },
      { label: 'CRED', href: `credpay://upi/pay?${q}` },
    ]
  }
  return []
}
