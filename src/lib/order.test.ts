import { describe, expect, it } from 'vitest'
import {
  batchNumeral, checkoutErrors, clearDrafts, draftKey, firstBadLine, fitSize, fitToForm, gradYear, hoodieYear, itemCap, lineErrors, lineToCart, linesTotal, newLine, pickProduct, restoreDraft, type Draft, type Line,
} from './order'
import type { FormProduct, OrderForm } from './types'

const navy: FormProduct = {
  id: 'navy', name: 'Classic Navy', colour: 'Navy Blue', price_inr: 699, sizes: ['XS', 'S', 'M', 'L', 'XXXL'], description: null, photo_paths: [], allow_custom_size: true,
}
const black: FormProduct = {
  id: 'black', name: 'Premium Black', colour: 'Black', price_inr: 1049, sizes: ['S', 'M', 'L'], description: null, photo_paths: [], allow_custom_size: false,
}
const form: OrderForm = {
  round: {
    campaign_id: 'r1', title: 'Tees', intro: null, item_cap: 6, student_batches: ["PG'25", "PG'26"], courses: ['PGDM'], sections: ['A', 'B'],
    print_batches: ["PG'25", "PG'26"], name_max: 12, team_only: false,
  },
  products: [navy, black],
  qr: null,
  me: null,
  email: 'x@mdi.ac.in',
  team_only_round_open: false,
  is_form_admin: false,
}
const me = { name: 'Asha Verma', phone: '9876543210', roll_no: 'PG26123', batch: "PG'26", course: 'PGDM', section: 'B' }

const line = (over: Partial<Line> = {}): Line => ({
  key: 'k', product_id: 'navy', size: 'M', custom: false, custom_size: '', name: 'ASHA', no_name: false, batch: "PG'26", ...over,
})

describe('batch numeral', () => {
  it('takes the last two digits', () => {
    expect(batchNumeral("PG'26")).toBe('26')
    expect(batchNumeral('PGDM 2027')).toBe('27')
    expect(batchNumeral('Staff')).toBe('')
  })
  it('prints the graduation year on the hoodie front: two years after the batch', () => {
    expect(gradYear("PG'24")).toBe('26')
    expect(gradYear("PG'25")).toBe('27')
    expect(gradYear("PG'26")).toBe('28')
    expect(gradYear('')).toBe('')
  })
  it("the hoodie front: an alum's year, or nothing for No batch", () => {
    expect(hoodieYear("PG'15")).toBe('17')
    expect(hoodieYear('No batch')).toBe('none')
    expect(hoodieYear('')).toBe('27')
  })
})

describe('new items', () => {
  it('starts on M, the last print batch, empty name', () => {
    const l = newLine(form)
    expect(l).toMatchObject({ product_id: 'navy', size: 'M', name: '', no_name: false, batch: "PG'26" })
  })
  it("prints the student's own batch when it's on the list", () => {
    expect(newLine({ ...form, me: { batch: "PG'25" } }).batch).toBe("PG'25")
  })
  it('copies colour, size, name and batch from the previous item', () => {
    const l = newLine(form, line({ product_id: 'black', size: 'L', name: 'RAVI', batch: "PG'25" }))
    expect(l).toMatchObject({ product_id: 'black', size: 'L', name: 'RAVI', batch: "PG'25", custom: false })
    expect(l.key).not.toBe('k')
  })
  it('caps items at 6 even if the round allows more', () => {
    expect(itemCap({ ...form.round!, item_cap: 10 })).toBe(6)
    expect(itemCap({ ...form.round!, item_cap: 2 })).toBe(2)
  })
})

describe('switching colour', () => {
  it('keeps the size when it is made', () => {
    expect(pickProduct(line({ size: 'L' }), black)).toEqual({ line: line({ size: 'L', product_id: 'black' }), note: null })
  })
  it('moves to M and says so when the size is not made', () => {
    const r = pickProduct(line({ size: 'XXXL' }), black)
    expect(r.line.size).toBe('M')
    expect(r.note).toMatch(/XXXL isn't made in Black/)
  })
  it('drops a custom size when the product has no custom sizes', () => {
    const r = pickProduct(line({ custom: true, custom_size: 'Chest 44' }), black)
    expect(r.line.custom).toBe(false)
    expect(r.note).toMatch(/listed sizes/)
  })
  it('fitSize falls back to the first size without M', () => {
    expect(fitSize({ ...black, sizes: ['L', 'XL'] }, 'S')).toBe('L')
  })
})

describe('item checks', () => {
  it('a complete item has no errors', () => {
    expect(lineErrors(line(), form)).toEqual({})
  })
  it('asks for a name unless No name is chosen', () => {
    expect(lineErrors(line({ name: ' ' }), form).name).toMatch(/No name/)
    expect(lineErrors(line({ name: '', no_name: true }), form)).toEqual({})
  })
  it('uses the database name rules', () => {
    expect(lineErrors(line({ name: 'ABCDEFGHIJKLM' }), form).name).toMatch(/12/)
  })
  it('checks custom sizes only where allowed', () => {
    expect(lineErrors(line({ custom: true, custom_size: 'Chest 40 / Length 29' }), form)).toEqual({})
    expect(lineErrors(line({ custom: true, custom_size: 'x' }), form).size).toBeTruthy()
    expect(lineErrors(line({ product_id: 'black', custom: true, custom_size: 'Chest 40' }), form).size).toMatch(/list/)
  })
  it('flags products that left the form; a batch is from the list, No batch, or PG\' and two digits', () => {
    expect(lineErrors(line({ product_id: 'gone' }), form).product).toBeTruthy()
    expect(lineErrors(line({ batch: 'No batch' }), form).batch).toBeUndefined()
    expect(lineErrors(line({ batch: "PG'15" }), form).batch).toBeUndefined()
    expect(lineErrors(line({ batch: "PG'" }), form).batch).toMatch(/two digits/)
    expect(lineErrors(line({ batch: "PG'2015" }), form).batch).toMatch(/two digits/)
    expect(lineErrors(line({ batch: '' }), form).batch).toMatch(/Pick the batch/)
  })
  it('finds the first item that needs fixing', () => {
    expect(firstBadLine([line(), line({ name: '' }), line({ size: '' })], form)).toBe(1)
    expect(firstBadLine([line()], form)).toBe(-1)
  })
})

describe('cart', () => {
  it('turns items into what submit_order takes', () => {
    expect(lineToCart(line())).toEqual({ key: 'k', product_id: 'navy', size: 'M', print_name: 'ASHA', print_batch: "PG'26" })
    expect(lineToCart(line({ no_name: true, name: 'OLD' })).print_name).toBeNull()
    expect(lineToCart(line({ custom: true, custom_size: ' Chest 44 ' })).size).toBe('Chest 44')
  })
  it('totals the prices from the form', () => {
    expect(linesTotal(form, [line(), line({ product_id: 'black' })])).toBe(1748)
  })
  it('a special discount (₹100 off) is on its items only; the rest in full', () => {
    const special: OrderForm = {
      ...form,
      round: { ...form.round!, discount_pct: 0, special_off_inr: 100, discount_items: 2 },
      products: [{ ...navy, price_inr: 599, list_price_inr: 699 }, { ...black, price_inr: 949, list_price_inr: 1049 }],
    }
    expect(linesTotal(special, [line(), line(), line()])).toBe(599 + 599 + 699)
    expect(linesTotal({ ...special, round: { ...special.round!, discount_items: 0 } }, [line()])).toBe(699)
  })
})

describe('draft in this browser', () => {
  const d3 = (over: Partial<Draft> = {}): Draft => ({ v: 3, step: 'customise', details: me, bag: [line()], wip: line({ key: 'w' }), editing: null, txn: '', shot: null, ...over })
  it('is per account and round', () => {
    expect(draftKey('u1', 'r1')).toBe('mart-order-draft:u1:r1')
  })
  it('starts on the customiser with an empty bag and one item on the stage', () => {
    const r = restoreDraft(null, { ...form, me })
    expect(r).toMatchObject({ step: 'customise', bag: [], editing: null })
    expect(r.wip).toMatchObject({ product_id: 'navy', size: 'M', batch: "PG'26" })
    expect(r.details).toEqual({ ...me, address: '' })
  })
  it('survives junk', () => {
    expect(restoreDraft('{not json', form).bag).toEqual([])
  })
  it('restores a draft and drops items no longer on sale', () => {
    const saved = JSON.stringify(d3({ step: 'checkout', bag: [line(), line({ key: 'g', product_id: 'gone' })], txn: '123456789012', shot: 'u/s.jpg' }))
    const r = restoreDraft(saved, form)
    expect(r.bag.map((l) => l.key)).toEqual(['k'])
    expect(r).toMatchObject({ step: 'checkout', txn: '123456789012', shot: 'u/s.jpg' })
  })
  it('goes back to the customiser if a bag item needs fixing or the bag is empty', () => {
    expect(restoreDraft(JSON.stringify(d3({ step: 'checkout', bag: [line({ name: '' })] })), form).step).toBe('customise')
    expect(restoreDraft(JSON.stringify(d3({ step: 'checkout', bag: [] })), form).step).toBe('customise')
  })
  it('keeps editing a bag item only while it is in the bag', () => {
    expect(restoreDraft(JSON.stringify(d3({ editing: 'k' })), form).editing).toBe('k')
    expect(restoreDraft(JSON.stringify(d3({ editing: 'nope' })), form).editing).toBeNull()
  })
  it('reads four-step drafts: finished items into the bag, the unfinished one onto the stage', () => {
    const v2 = JSON.stringify({ v: 2, step: 'items', details: me, lines: [line(), line({ key: 'half', name: '' })], cur: 1, txn: '', shot: null })
    const r = restoreDraft(v2, form)
    expect(r.bag.map((l) => l.key)).toEqual(['k'])
    expect(r.wip.key).toBe('half')
    expect(r.step).toBe('customise')
    const paying = JSON.stringify({ v: 2, step: 'review', details: me, lines: [line()], cur: 0, txn: 'X', shot: 's' })
    expect(restoreDraft(paying, form)).toMatchObject({ step: 'checkout', txn: 'X', shot: 's' })
  })
  it('reads drafts saved before the redesign', () => {
    const old = JSON.stringify({
      step: 'payment', details: me, txn: 'ABC123', shot: null,
      cart: [
        { key: 'a', product_id: 'navy', size: 'M', print_name: null, print_batch: "PG'26" },
        { key: 'b', product_id: 'navy', size: 'Chest 44', print_name: 'RAVI', print_batch: "PG'25" },
      ],
    })
    const r = restoreDraft(old, form)
    expect(r.bag).toHaveLength(2)
    expect(r.bag[0]).toMatchObject({ no_name: true, name: '', size: 'M', custom: false })
    expect(r.bag[1]).toMatchObject({ custom: true, custom_size: 'Chest 44', name: 'RAVI' })
    expect(r.step).toBe('checkout')
    expect(r.bag.map(lineToCart)[1]).toEqual({ key: 'b', product_id: 'navy', size: 'Chest 44', print_name: 'RAVI', print_batch: "PG'25" })
  })
  it('never restores more items than the round allows', () => {
    const saved = JSON.stringify(d3({ bag: Array.from({ length: 8 }, (_, i) => line({ key: String(i) })) }))
    expect(restoreDraft(saved, { ...form, round: { ...form.round!, item_cap: 3 } }).bag).toHaveLength(3)
  })
})

describe('checkout', () => {
  const ready: Draft = { v: 3, step: 'checkout', details: me, bag: [line()], wip: line({ key: 'w' }), editing: null, txn: '123456789012', shot: 'u/s.jpg' }
  const withQr = { ...form, qr: { id: 'q', payee_name: 'MART', upi_id: null, image_path: 'qr/a.png' } }
  it('is ready only with items, details, a live QR, a UTR and a screenshot', () => {
    expect(checkoutErrors(ready, withQr)).toEqual([])
    expect(checkoutErrors({ ...ready, bag: [] }, withQr)).toContain('Your bag is empty.')
    expect(checkoutErrors({ ...ready, details: { ...me, phone: '' } }, withQr)).toContain('Fill in your details.')
    expect(checkoutErrors({ ...ready, shot: null }, withQr)).toContain('Add the payment screenshot.')
    expect(checkoutErrors({ ...ready, txn: '' }, withQr)).toContain('Add the UPI transaction ID.')
    expect(checkoutErrors(ready, form)).toContain("Payment isn't open yet.")
    expect(checkoutErrors({ ...ready, bag: [line({ name: '' })] }, withQr)[0]).toMatch(/^Item 1:/)
  })
})

describe('products changing while the form is open', () => {
  const d = (over: Partial<Draft> = {}): Draft => ({ v: 3, step: 'customise', details: me, bag: [line()], wip: line({ key: 'w' }), editing: null, txn: '', shot: null, ...over })
  it('leaves a draft alone when every item is still on sale', () => {
    const x = d()
    expect(fitToForm(x, form)).toBe(x)
  })
  it('drops bag items whose product left', () => {
    expect(fitToForm(d({ bag: [line(), line({ key: 'g', product_id: 'gone' })] }), form).bag.map((l) => l.key)).toEqual(['k'])
  })
  it('puts a product on sale on the stage when the round switched (polos to hoodies)', () => {
    const hoodie = { ...navy, id: 'hoodie', colour: 'Maroon' }
    const r = fitToForm(d({ step: 'checkout' }), { ...form, products: [hoodie] })
    expect(r.bag).toEqual([])
    expect(r.wip).toMatchObject({ product_id: 'hoodie', size: 'M' })
    expect(r.step).toBe('customise')
  })
})

describe('sign-out', () => {
  it('removes every order draft and nothing else', () => {
    const data = new Map([['mart-order-draft:u1:r1', '{}'], ['mart-order-draft:u2:r1', '{}'], ['mart-order-form-auth', 'x'], ['other', 'y']])
    const store = {
      get length() { return data.size },
      key: (i: number) => [...data.keys()][i] ?? null,
      removeItem: (k: string) => void data.delete(k),
    }
    clearDrafts(store)
    expect([...data.keys()]).toEqual(['mart-order-form-auth', 'other'])
  })
})
