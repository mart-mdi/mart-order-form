// Discounts for listed emails (e.g. MART members). The database works the price out
// (public.form_price in mart-orders 20261214120000_form_discounts.sql); this mirrors it for the demo.

/** The price less the percentage, rounded up to the next 20 rupees: 1199 at 10% -> 1080, 1299 -> 1180. No discount = the price. */
export const discountedPrice = (price: number, pct: number) =>
  pct > 0 ? Math.ceil((price * (100 - pct)) / 2000) * 20 : price

/** Member prices set outright per full price, e.g. { "1299": 999 } (form_rounds.discount_prices). */
export type MemberPrices = Record<string, number>

/** What a listed student pays (as public.form_member_price): a member price set for this full price,
 *  else the percentage; never more than the full price. pct 0 = not listed: the full price. */
export const memberPrice = (price: number, pct: number, prices: MemberPrices = {}) =>
  pct > 0 ? Math.min(price, prices[String(price)] ?? discountedPrice(price, pct)) : price

/** The % off to show for a member price: the round's percentage when that is where the price came from,
 *  else worked out from the two prices (1299 -> 999: 23%). */
export const percentOff = (full: number, paid: number, pct: number) =>
  pct > 0 && paid === discountedPrice(full, pct) ? pct : full > 0 ? Math.round(((full - paid) * 100) / full) : 0

/** What each item costs when only `n` items per order get the member price (as submit_order):
 *  the ones with the biggest discount, then the earliest. `full` and `member` are per item. */
export function pricesWithDiscount(full: number[], member: number[], n: number): number[] {
  const order = full.map((_, i) => i).sort((a, b) => (full[b] - member[b]) - (full[a] - member[a]) || a - b)
  const on = new Set(order.slice(0, Math.max(0, n)))
  return full.map((f, i) => (on.has(i) ? member[i] : f))
}

/** Email IDs typed or pasted into the Admin box: one per line, or separated by commas, spaces or semicolons. */
export const parseEmails = (text: string) =>
  [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))]
