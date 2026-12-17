// `npm run dev:demo`: an in-memory backend with made-up data, for trying the form without
// accounts. Applies the same rules as submit_order() so errors look real. Not in the production bundle.
import type { Api } from './api'
import { memberPrice, pricesWithDiscount, type MemberPrices } from './discount'
import { NO_BATCH, clearDrafts, ownBatchOk } from './order'
import type { AdminQr, AdminRound, MyOrder, OrderForm, PaymentStatus, SpecialDiscount } from './types'
import { detailsErrors, normalisePhone, normaliseRoll, normaliseTxn, printNameError, sizeOk, txnError } from './validate'

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const uid = () => Math.random().toString(36).slice(2, 10)

const svg = (body: string, w = 240, h = 240) =>
  'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`)

/** A fake QR-looking square (not scannable) with DEMO across it. */
function demoQr(seed: string): string {
  let cells = ''
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let y = 0; y < 25; y++)
    for (let x = 0; x < 25; x++) {
      h = (h * 1103515245 + 12345) >>> 0
      const finder = (x < 7 && y < 7) || (x > 17 && y < 7) || (x < 7 && y > 17)
      const on = finder ? (x % 6 === 0 || y % 6 === 0 || (x % 6 > 1 && x % 6 < 5 && y % 6 > 1 && y % 6 < 5)) : h % 3 === 0
      if (on) cells += `<rect x="${20 + x * 8}" y="${20 + y * 8}" width="8" height="8"/>`
    }
  return svg(`<rect width="240" height="240" fill="#fff"/><g fill="#111">${cells}</g><rect x="60" y="104" width="120" height="32" rx="6" fill="#d2491b"/><text x="120" y="126" font-family="sans-serif" font-size="18" font-weight="700" fill="#fff" text-anchor="middle">DEMO</text>`)
}

export function createDemoApi(): Api {
  const me = { id: 'demo-student', email: 'pgdm26demo_s@mdi.ac.in' }
  let signedIn = false
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((f) => f())

  const campaignId = 'demo-round'
  // the round's discount list (as form_discounts): empty until a form admin adds emails in Admin
  const discount = { pct: 10, maxItems: 2, emails: [] as string[], prices: {} as MemberPrices }
  // special per-person discounts (as form_special_discounts): ₹ off per item, replaces the member price
  let specials: SpecialDiscount[] = []
  const mySpecial = () => specials.find((s) => s.email === me.email)
  const myOff = () => mySpecial()?.off_inr ?? 0
  const myPct = () => (myOff() > 0 ? 0 : discount.emails.includes(me.email) ? discount.pct : 0)
  // items this student already got at the member price / with their special discount (as form_discount_used / form_special_used)
  let discountUsed = 0
  let specialUsed = 0
  const myDiscountItems = () => (myOff() > 0 ? Math.max(mySpecial()!.max_items - specialUsed, 0) : Math.max(discount.maxItems - discountUsed, 0))
  const itemPrice = (full: number) => (myOff() > 0 ? Math.max(full - myOff(), 0) : memberPrice(full, myPct(), discount.prices))
  const hasDiscount = () => myOff() > 0 || myPct() > 0
  // listed emails get the member price on at most discount.maxItems items per order (as submit_order)
  const round = {
    campaign_id: campaignId, is_open: true, title: 'Batch Tees 2026', intro: 'Orders close Friday 6 pm. Collect from MART when your item is ready.',
    item_cap: 6, name_max: 12, team_only: false, theme: 'tees' as 'tees' | 'hoodies',
    // the demo's deadline: 3 days, 5 hours from when the page loaded
    closes_at: new Date(Date.now() + (3 * 24 + 5) * 3600e3).toISOString() as string | null,
    student_batches: ["PG'24", "PG'25", "PG'26"], courses: ['PGDM', 'PGDM-HRM', 'PGDM-IB', 'PGDM-BFS', 'PGDM-BN'],
    sections: ['A', 'B', 'C', 'D', 'E', 'F', 'NA'], print_batches: ["PG'24", "PG'25", "PG'26"],
  }
  const classic = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']
  const premium = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']
  const tees = [
    { id: 'navy', name: 'Classic MDI Navy Blue', colour: 'Navy Blue', price_inr: 699, sizes: classic, ordered: 3, form: { shown: true, description: 'Cotton polo, MDI print on the back.', photo_paths: [], allow_custom_size: true } },
    { id: 'pink', name: 'Classic MDI Baby Pink', colour: 'Baby Pink', price_inr: 699, sizes: classic, ordered: 1, form: { shown: true, description: 'Cotton polo, MDI print on the back.', photo_paths: [], allow_custom_size: true } },
    { id: 'black', name: 'Premium UCB Black', colour: 'Black', price_inr: 1049, sizes: premium, ordered: 0, form: { shown: true, description: 'United Colors of Benetton polo.', photo_paths: [], allow_custom_size: false } },
    { id: 'white', name: 'Premium UCB White', colour: 'White', price_inr: 1049, sizes: premium, ordered: 0, form: { shown: true, description: 'United Colors of Benetton polo.', photo_paths: [], allow_custom_size: false } },
  ]
  const hoodieSizes = ['S', 'M', 'L', 'XL', 'XXL']
  const hoodie = (id: string, name: string, colour: string, description = 'Oversized fleece hoodie. Mandevian print on the back, batch year on the front.') =>
    ({ id, name, colour, price_inr: 1299, sizes: hoodieSizes, ordered: 0, form: { shown: true, description, photo_paths: [] as string[], allow_custom_size: false } })
  // three styles: pullover and full zip in black, sage and plum, the quarter-zip in navy only
  const hoodies = [
    hoodie('h-black', 'Winter Hoodie Black', 'Black'),
    hoodie('h-sage', 'Winter Hoodie Sage', 'Sage'),
    hoodie('h-plum', 'Winter Hoodie Plum', 'Plum'),
    hoodie('z-black', 'Zip Hoodie Black', 'Black', 'Full-zip fleece hoodie with pockets. Mandevian print on the back, batch year on the front.'),
    hoodie('z-sage', 'Zip Hoodie Sage', 'Sage', 'Full-zip fleece hoodie with pockets. Mandevian print on the back, batch year on the front.'),
    hoodie('z-plum', 'Zip Hoodie Plum', 'Plum', 'Full-zip fleece hoodie with pockets. Mandevian print on the back, batch year on the front.'),
    hoodie('h-navy', 'Quarter Zip Navy', 'Navy', 'Quarter-zip fleece. MDI on the chest, plain back.'),
  ]
  // the demo round sells polos or hoodies depending on its theme
  const cur = () => (round.theme === 'hoodies' ? hoodies : tees)
  const roundName = () => (round.theme === 'hoodies' ? 'Winter Hoodies 2026' : 'Batch Tees 2026')
  const superAdmin = true
  const now = () => new Date().toISOString()
  const qrs: AdminQr[] = [
    { id: 'qr1', payee_name: 'Animesh (MART)', upi_id: 'animesh@okdemo', image_path: 'qr/animesh.svg', active: true, rotation_pos: 1, activated_at: now(), deactivated_at: null, created_at: now() },
    { id: 'qr2', payee_name: 'Ekta (MART)', upi_id: 'ekta@okdemo', image_path: 'qr/ekta.svg', active: false, rotation_pos: 2, activated_at: null, deactivated_at: null, created_at: now() },
  ]
  const files = new Map<string, string>()
  const usedTxns = new Set<string>(['400000000001'])
  let profile: OrderForm['me'] = null
  const orders: MyOrder[] = [
    {
      key: 'old', round: 'Reopening round 2025', submitted_at: '2025-11-02T10:15:00+05:30', total_inr: 599, payment_status: 'received',
      items: [{ product: 'Classic MDI Navy Blue', colour: 'Navy Blue', size: 'M', print_name: 'DEMO', print_batch: "PG'26", status: 'handed_over', price_inr: 599 }],
    },
  ]

  const fail = (msg: string): never => {
    throw new Error(msg)
  }

  return {
    mode: 'demo',
    async getUser() {
      await delay(100)
      return signedIn ? me : null
    },
    onAuthChange(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    async signIn() {
      await delay(300)
      signedIn = true
      notify()
    },
    async signOut() {
      try {
        clearDrafts(localStorage)
      } catch {
        /* storage blocked */
      }
      signedIn = false
      notify()
    },

    async getLook() {
      await delay(60)
      return round.is_open ? round.theme : 'tees'
    },

    async getDeadline() {
      await delay(60)
      return round.is_open ? round.closes_at : null
    },

    async getForm() {
      await delay()
      const active = qrs.find((q) => q.active)
      return {
        round: round.is_open ? { ...round, title: round.title || 'Batch Tees 2026', discount_pct: myPct(), special_off_inr: myOff() || null, discount_items: hasDiscount() ? myDiscountItems() : null } : null,
        products: round.is_open
          ? cur().filter((p) => p.form.shown).map((p) => ({
              id: p.id, name: p.name, colour: p.colour, price_inr: itemPrice(p.price_inr), list_price_inr: p.price_inr, sizes: p.sizes,
              description: p.form.description, photo_paths: p.form.photo_paths, allow_custom_size: p.form.allow_custom_size,
            }))
          : [],
        qr: active ? { id: active.id, payee_name: active.payee_name, upi_id: active.upi_id, image_path: active.image_path } : null,
        me: profile,
        email: me.email,
        team_only_round_open: false, // the demo user counts as a MART team member
        is_form_admin: true,
      }
    },

    async fileUrl(_bucket, path) {
      return files.get(path) ?? (path.startsWith('qr/') ? demoQr(path) : svg('<rect width="240" height="240" fill="#ccd"/>'))
    },

    async uploadScreenshot(userId, file) {
      await delay(400)
      const path = `${userId}/${Date.now()}.jpg`
      files.set(path, URL.createObjectURL(file))
      return path
    },

    async submitOrder({ campaignId: cid, details, items, payment }) {
      await delay(600)
      if (cid !== campaignId || !round.is_open) fail('Orders for this round are closed')
      const de = Object.values(detailsErrors(details, round))
      if (de.length) fail(de[0]!)
      if (items.length < 1) fail('Add at least one item')
      if (items.length > Math.min(round.item_cap, 6)) fail(`At most ${Math.min(round.item_cap, 6)} items per order`)
      items.forEach((it, i) => {
        const p = cur().find((x) => x.id === it.product_id && x.form.shown) ?? fail(`Item ${i + 1}: this product is not on the form`)
        if (!sizeOk({ ...p, ...p.form }, it.size)) fail(`Item ${i + 1}: pick a size from the list`)
        if (!(round.print_batches.includes(it.print_batch) || it.print_batch === NO_BATCH || ownBatchOk(it.print_batch))) fail(`Item ${i + 1}: pick the batch to print`)
        if (it.print_name && printNameError(it.print_name, round.name_max)) fail(`Item ${i + 1}: name on the back is too long (max ${round.name_max})`)
      })
      const qr = qrs.find((q) => q.id === payment.qr_id && (q.active || q.rotation_pos != null || (q.deactivated_at && Date.now() - Date.parse(q.deactivated_at) < 7.2e6)))
      if (!qr) fail('That payment QR is no longer in use. Reload the page and pay to the new QR.')
      const te = txnError(payment.txn_id)
      if (te) fail(te)
      const txn = normaliseTxn(payment.txn_id)
      if (usedTxns.has(txn)) fail('This transaction ID is already used for an order')
      if (!files.has(payment.screenshot_path)) fail('Upload the payment screenshot')
      usedTxns.add(txn)
      // the address as submit_order keeps it: one line, blank = none
      profile = { ...details, phone: normalisePhone(details.phone), roll_no: normaliseRoll(details.roll_no), address: (details.address ?? '').replace(/\s*[\r\n]+\s*/g, ', ').trim() }
      const listed = items.map((it) => cur().find((x) => x.id === it.product_id)!.price_inr)
      const charged = pricesWithDiscount(listed, listed.map(itemPrice), hasDiscount() ? myDiscountItems() : 0)
      const got = charged.filter((x, i) => x < listed[i]!).length
      if (myOff() > 0) specialUsed += got
      else discountUsed += got
      const lines = items.map((it, i) => {
        const p = cur().find((x) => x.id === it.product_id)!
        p.ordered++
        const std = p.sizes.includes(it.size.toUpperCase())
        return { product: p.name, colour: p.colour, size: std ? it.size.toUpperCase() : it.size.trim(), print_name: it.print_name, print_batch: it.print_batch, status: 'ordered' as const, price_inr: charged[i]! }
      })
      const total = lines.reduce((s, l) => s + l.price_inr, 0)
      const at = now()
      orders.unshift({ key: uid(), round: round.title, submitted_at: at, total_inr: total, payment_status: 'unchecked' as PaymentStatus, items: lines })
      return { order_id: orders[0]!.key, items: lines.length, total_inr: total, submitted_at: at }
    },

    async myOrders() {
      await delay()
      return structuredClone(orders)
    },
    async otherQrs() {
      await delay()
      return qrs.filter((q) => q.rotation_pos != null && !q.active).map(({ id, payee_name, upi_id, image_path }) => ({ id, payee_name, upi_id, image_path }))
    },

    admin: {
      async state() {
        await delay()
        const r: AdminRound = { campaign_id: campaignId, name: roundName(), orders: orders.length - 1, form: { ...round }, products: structuredClone(cur()) }
        const other: AdminRound = { campaign_id: 'hoodies', name: 'Hoodies 2027', orders: 0, form: null, products: [] }
        return { rounds: [r, other], qrs: structuredClone(qrs) }
      },
      async setOpen(cid, open) {
        await delay()
        if (cid === campaignId) round.is_open = open
        else fail('Demo: only the first round has products')
      },
      async saveRound(_cid, patch) {
        await delay()
        Object.assign(round, patch)
      },
      async saveProduct(id, patch) {
        await delay()
        const p = cur().find((x) => x.id === id) ?? fail('Unknown product')
        if ('price_inr' in patch || 'sizes' in patch) fail('Prices, sizes and names are changed in MART Orders, not on the order form')
        Object.assign(p.form, patch)
      },
      async uploadAsset(folder, file) {
        await delay(300)
        const path = `${folder}/${Date.now()}.jpg`
        files.set(path, URL.createObjectURL(file))
        return path
      },
      async addQr(q) {
        await delay()
        qrs.unshift({ ...q, id: uid(), active: false, rotation_pos: null, activated_at: null, deactivated_at: null, created_at: now() })
      },
      async setActiveQr(id) {
        await delay()
        for (const q of qrs) {
          if (q.active && q.id !== id) {
            q.active = false
            q.deactivated_at = now()
          }
        }
        const q = id ? qrs.find((x) => x.id === id) : null
        if (q && !q.active) {
          q.active = true
          q.activated_at = now()
        }
      },
      async deleteQr(id) {
        await delay()
        const i = qrs.findIndex((q) => q.id === id)
        if (i < 0) fail('Unknown QR')
        if (qrs[i].active) fail('Take this QR down before deleting it.')
        qrs.splice(i, 1)
      },
      // shortcut: the demo doesn't move the live QR after orders; the database does
      async setQrRotation(ids) {
        await delay()
        for (const q of qrs) q.rotation_pos = ids.includes(q.id) ? ids.indexOf(q.id) + 1 : null
        if (ids.length && !qrs.some((q) => q.active && ids.includes(q.id))) await this.setActiveQr(ids[0])
      },
      async qrRotation() {
        return { round: 1, cap: 10, used: 0 }
      },
      async isSuper() {
        return superAdmin
      },
      async discounts(cid) {
        await delay(80)
        if (cid !== campaignId) return { pct: 10, max_items: 2, prices: {}, emails: [] }
        return { pct: discount.pct, max_items: discount.maxItems, prices: { ...discount.prices }, emails: [...discount.emails] }
      },
      async saveDiscounts(cid, pct, emails, maxItems, prices) {
        await delay()
        if (cid !== campaignId) fail('Demo: only the first round has products')
        if (!(pct >= 1 && pct <= 90)) fail('The discount must be between 1% and 90%')
        const list = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))].sort()
        const bad = list.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
        if (bad) fail(`Not an email ID: ${bad}`)
        if (!(maxItems >= 1 && maxItems <= 6)) fail('Discounted items per order must be between 1 and 6')
        for (const [k, v] of Object.entries(prices)) {
          if (!/^[1-9]\d{0,5}$/.test(k) || !Number.isInteger(v) || v < 1 || v >= Number(k)) fail(`The member price for ₹${k} must be a whole number of rupees below ₹${k}`)
        }
        discount.prices = { ...prices }
        discount.pct = pct
        discount.maxItems = maxItems
        discount.emails = list
        return list.length
      },
      async specialDiscounts(cid) {
        await delay(80)
        return cid === campaignId ? specials.map((s) => ({ ...s })) : []
      },
      async saveSpecialDiscount(cid, email, offInr, maxItems, note) {
        await delay()
        if (cid !== campaignId) fail('Demo: only the first round has products')
        const e = email.trim().toLowerCase()
        if (offInr === null) { specials = specials.filter((s) => s.email !== e); return }
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) fail(`Not an email ID: ${e}`)
        if (!(Number.isInteger(offInr) && offInr >= 1)) fail('The discount must be a whole number of rupees, at least ₹1')
        if (!(maxItems >= 1 && maxItems <= 6)) fail('Discounted items must be between 1 and 6')
        const s = { email: e, off_inr: offInr, max_items: maxItems, note: note?.trim() || null }
        specials = [...specials.filter((x) => x.email !== e), s]
      },
      async setTheme(cid, theme) {
        await delay()
        if (!superAdmin) fail('Only MART super admins can change the form theme')
        if (cid !== campaignId) fail('Demo: only the first round has products')
        round.theme = theme
        round.title = roundName()
      },
    },
  }
}
