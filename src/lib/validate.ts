// Checks as the student types. The same rules are enforced again in submit_order() in the database;
// keep the two in step (mart-orders/supabase/migrations/20261123120100_order_form.sql).
import type { FormProduct, FormRound, StudentDetails } from './types'

export const MAX_ITEMS = 6

/** Batch choices besides the round's list: no batch, or another batch typed as PG' and two digits (e.g. an alum's). */
export const NO_BATCH = 'No batch'
export const OTHER_BATCH = 'Other'
export const OWN_PREFIX = "PG'"
/** a typed batch: anything that isn't in the round's list and isn't No batch */
export const isOwnBatch = (batches: readonly string[], b: string) => b !== NO_BATCH && !batches.includes(b)
export const ownBatchOk = (b: string) => /^PG'\d{2}$/.test(b)
/** the round's batches, No batch, or another PG'NN (database: form_print_batch()) */
export const batchOk = (batches: readonly string[], b: string) => batches.includes(b) || b === NO_BATCH || ownBatchOk(b)

/** "+91 98765 43210" -> "9876543210" */
export function normalisePhone(raw: string): string {
  const s = raw.replace(/[\s-]/g, '')
  const m = s.match(/^(?:\+91|91|0)?(\d{10})$/)
  return m ? m[1] : s
}

export function phoneError(raw: string): string | null {
  if (!raw.trim()) return 'Enter your mobile number'
  return /^[6-9]\d{9}$/.test(normalisePhone(raw)) ? null : 'Enter a 10-digit Indian mobile number'
}

export const normaliseRoll = (raw: string) => raw.trim().toUpperCase()

export function rollError(raw: string): string | null {
  if (!raw.trim()) return 'Enter your roll number'
  return /^[A-Z0-9][A-Z0-9/_-]{2,19}$/.test(normaliseRoll(raw)) ? null : 'Letters, digits, - or / only'
}

export function nameError(raw: string): string | null {
  const n = raw.trim()
  if (n.length < 2) return 'Enter your full name'
  return n.length > 80 ? 'That name is too long' : null
}

/** Sections that exist for a course: PGDM has A-F, PGDM-HRM and PGDM-IB only A and B, PGDM-BFS and PGDM-BN none (NA). */
const COURSE_SECTIONS: Record<string, string[]> = {
  'PGDM': ['A', 'B', 'C', 'D', 'E', 'F'],
  'PGDM-HRM': ['A', 'B'],
  'PGDM-IB': ['A', 'B'],
  'PGDM-BFS': ['NA'],
  'PGDM-BN': ['NA'],
}
export function sectionsFor(course: string, all: string[]): string[] {
  const allowed = COURSE_SECTIONS[course.toUpperCase()]
  if (!allowed) return all
  const list = all.filter((x) => allowed.includes(x))
  return list.length ? list : all
}

/** Longest delivery address the database keeps (submit_order). */
export const ADDRESS_MAX = 300

export function detailsErrors(d: StudentDetails, round: FormRound): Partial<Record<keyof StudentDetails, string>> {
  const e: Partial<Record<keyof StudentDetails, string>> = {}
  const n = nameError(d.name)
  if (n) e.name = n
  const p = phoneError(d.phone)
  if (p) e.phone = p
  const r = rollError(d.roll_no)
  if (r) e.roll_no = r
  if (!batchOk(round.student_batches, d.batch)) {
    e.batch = d.batch && isOwnBatch(round.student_batches, d.batch) ? "Type your batch: two digits after PG', e.g. 15" : 'Pick your batch'
  }
  if (!round.courses.includes(d.course)) e.course = 'Pick your course'
  if (!sectionsFor(d.course, round.sections).includes(d.section)) e.section = 'Pick your section'
  if ((d.address ?? '').trim().length > ADDRESS_MAX) e.address = `At most ${ADDRESS_MAX} characters`
  return e
}

/** What can be printed: any characters (in capitals); control characters and runs of spaces are dropped. */
export function cleanPrintName(raw: string, max: number): string {
  return Array.from(raw.toUpperCase().replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s{2,}/g, ' ').replace(/^\s+/, '')).slice(0, max).join('')
}

export function printNameError(name: string, max: number): string | null {
  const n = name.trim()
  if (!n) return null
  return Array.from(n).length > max ? `At most ${max} characters` : null
}

export function customSizeError(size: string): string | null {
  const s = size.trim()
  if (s.length < 2) return 'Describe the size, e.g. Chest 38 / Length 28'
  if (s.length > 40) return 'Keep it under 40 characters'
  return /^[A-Za-z0-9 ./"'-]+$/.test(s) ? null : 'Letters, numbers, spaces and . / " only'
}

export function sizeOk(p: FormProduct, size: string): boolean {
  if (p.sizes.includes(size.toUpperCase())) return true
  return p.allow_custom_size && customSizeError(size) === null
}

/** UPI transaction ID / UTR, as the database accepts it */
export const normaliseTxn = (raw: string) => raw.replace(/\s+/g, '').toUpperCase()
export function txnError(raw: string): string | null {
  const t = normaliseTxn(raw)
  if (!t) return 'Enter the transaction ID (UTR) from your payment app'
  return /^[A-Z0-9]{6,35}$/.test(t) ? null : 'Letters and digits only, as shown in your payment app'
}

export const inr = (n: number) => '₹' + n.toLocaleString('en-IN')
