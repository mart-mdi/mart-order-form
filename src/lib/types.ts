// Shapes returned by the database functions in mart-orders/supabase/migrations/20261123120100_order_form.sql

export interface FormRound {
  campaign_id: string
  title: string
  intro: string | null
  item_cap: number
  student_batches: string[]
  courses: string[]
  sections: string[]
  print_batches: string[]
  name_max: number
  /** only active MART team members can see and order in this round */
  team_only: boolean
  /** order deadline (ISO time) for the countdown; null/absent = none set */
  closes_at?: string | null
  /** the signed-in student's discount in this round (on the round's discount list); 0/absent = none */
  discount_pct?: number
  /** listed emails: how many items per order get the member price (null/absent = every item) */
  discount_items?: number | null
  /** a special discount for this person: ₹ off per item on discount_items items (replaces the member price) */
  special_off_inr?: number | null
}

export interface FormProduct {
  id: string
  name: string
  colour: string
  /** what this student pays (after their discount, if any) */
  price_inr: number
  /** the full price, when it differs (a discount); absent on older databases */
  list_price_inr?: number
  sizes: string[]
  description: string | null
  photo_paths: string[]
  allow_custom_size: boolean
}

export interface PaymentQr {
  id: string
  payee_name: string
  upi_id: string | null
  image_path: string
}

export interface StudentDetails {
  name: string
  phone: string
  roll_no: string
  batch: string
  course: string
  section: string
  /** optional delivery address (outside campus, Delhi NCR); absent in bags saved before it existed */
  address?: string
}

export interface OrderForm {
  round: FormRound | null
  products: FormProduct[]
  qr: PaymentQr | null
  me: Partial<StudentDetails> | null
  email: string
  /** a MART-team-only round is open, and this user is not on the team (so `round` is null) */
  team_only_round_open: boolean
  is_form_admin: boolean
}

export interface CartItem {
  key: string
  product_id: string
  size: string
  print_name: string | null
  print_batch: string
}

export interface SubmitResult {
  order_id: string
  items: number
  total_inr: number
  submitted_at: string
}

export type ItemStatus = 'ordered' | 'sent_to_vendor' | 'received' | 'handed_over'
export type PaymentStatus = 'unchecked' | 'received' | 'problem'

export interface MyOrder {
  key: string
  round: string
  submitted_at: string | null
  total_inr: number
  payment_status: PaymentStatus | null
  items: {
    product: string
    colour: string
    size: string
    print_name: string | null
    print_batch: string | null
    status: ItemStatus
    price_inr: number
  }[]
}

// ---- form admin ----
export interface AdminFormRound {
  campaign_id: string
  is_open: boolean
  title: string | null
  intro: string | null
  item_cap: number
  name_max: number
  team_only: boolean
  /** look on the order form; set by MART super admins only (missing before the migration) */
  theme?: 'tees' | 'hoodies'
  /** order deadline for the countdown (absent before migration 20261213150000) */
  closes_at?: string | null
}

export interface AdminProduct {
  id: string
  name: string
  colour: string
  price_inr: number
  sizes: string[]
  ordered: number
  form: { shown: boolean; description: string | null; photo_paths: string[]; allow_custom_size: boolean } | null
}

export interface AdminRound {
  campaign_id: string
  name: string
  form: AdminFormRound | null
  orders: number
  products: AdminProduct[]
}

export interface AdminQr extends PaymentQr {
  active: boolean
  /** place in the automatic rotation (1 = first); null = not rotated */
  rotation_pos: number | null
  activated_at: string | null
  deactivated_at: string | null
  created_at: string
}

/** Where the QR rotation stands: the live QR has had `used` of its `cap` orders this round. */
export interface QrRotation {
  round: number
  cap: number
  used: number
}

export interface AdminState {
  rounds: AdminRound[]
  qrs: AdminQr[]
}

/** Form-only display settings. Price, sizes and names are edited in MART Orders only. */
export interface ProductPatch {
  shown?: boolean
  description?: string | null
  photo_paths?: string[]
  allow_custom_size?: boolean
}

/** A round's discount for listed emails (form admins only) */
export interface DiscountList {
  pct: number
  /** most items per order for listed emails (everyone else: the round's limit); absent on older databases */
  max_items?: number
  /** member prices set outright: { "full price": member price }; absent on older databases */
  prices?: Record<string, number>
  emails: string[]
}

/** One person's special discount in a round (form admins only) */
export interface SpecialDiscount {
  email: string
  /** ₹ off per item */
  off_inr: number
  /** on at most this many items, across all their orders in the round */
  max_items: number
  note: string | null
}
