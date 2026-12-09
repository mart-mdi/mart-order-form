import { describe, expect, it } from 'vitest'
import { upiButtons, upiNote } from './upi'

const qr = { id: 'q1', payee_name: 'Ekta & Co (MART)', upi_id: 'ekta.s@okhdfcbank', image_path: 'qr/e.png' }
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130 Mobile'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130'

describe('upiButtons', () => {
  it('builds one encoded upi:// link on Android', () => {
    const b = upiButtons(qr, 1299, '24PGP/123', ANDROID)
    expect(b).toEqual([{
      label: 'Pay with UPI app',
      href: 'upi://pay?pa=ekta.s%40okhdfcbank&pn=Ekta%20%26%20Co%20(MART)&am=1299.00&cu=INR&tn=MART%2024PGP123',
    }])
  })

  it('formats the amount with 2 decimals', () => {
    expect(upiButtons(qr, 649.5, 'X', ANDROID)[0].href).toContain('&am=649.50&')
  })

  it('gives iPhones one link per app with the same fields', () => {
    const b = upiButtons(qr, 500, 'R1', IPHONE)
    expect(b.map((x) => x.label)).toEqual(['Google Pay', 'PhonePe', 'Paytm', 'CRED'])
    expect(b.map((x) => x.href.split('?')[0])).toEqual(['gpay://upi/pay', 'phonepe://pay', 'paytmmp://pay', 'credpay://upi/pay'])
    for (const x of b) expect(x.href.split('?')[1]).toBe('pa=ekta.s%40okhdfcbank&pn=Ekta%20%26%20Co%20(MART)&am=500.00&cu=INR&tn=MART%20R1')
  })

  it('gives no button on desktop or without a UPI ID', () => {
    expect(upiButtons(qr, 500, 'R1', DESKTOP)).toEqual([])
    expect(upiButtons({ ...qr, upi_id: null }, 500, 'R1', ANDROID)).toEqual([])
    expect(upiButtons(null, 500, 'R1', IPHONE)).toEqual([])
  })
})

describe('upiNote', () => {
  it('keeps letters, digits and spaces, max 30 chars', () => {
    expect(upiNote('24-PGP_0123')).toBe('MART 24PGP0123')
    expect(upiNote('')).toBe('MART')
    const long = upiNote('A'.repeat(50))
    expect(long).toHaveLength(30)
    expect(long).toMatch(/^MART A+$/)
  })
})
