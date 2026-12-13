// Discounts for listed emails (e.g. MART members). The database works the price out
// (public.form_price in mart-orders 20261214120000_form_discounts.sql); this mirrors it for the demo.

/** The price less the percentage, rounded up to the next 10 rupees: 1199 at 10% -> 1080. No discount = the price. */
export const discountedPrice = (price: number, pct: number) =>
  pct > 0 ? Math.ceil((price * (100 - pct)) / 1000) * 10 : price

/** Email IDs typed or pasted into the Admin box: one per line, or separated by commas, spaces or semicolons. */
export const parseEmails = (text: string) =>
  [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))]
