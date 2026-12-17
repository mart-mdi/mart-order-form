import type { ThemeId } from './theme'
import type {
  DiscountList, SpecialDiscount,
  AdminFormRound, AdminState, CartItem, MyOrder, OrderForm, PaymentQr, ProductPatch, QrRotation, StudentDetails, SubmitResult,
} from './types'

export interface AuthUser {
  id: string
  email: string
}

export type Bucket = 'form-assets' | 'payment-screenshots'

/** Everything the screens need. Two versions: Supabase (real) and an in-memory demo. */
export interface Api {
  mode: 'supabase' | 'demo'
  getUser(): Promise<AuthUser | null>
  onAuthChange(cb: () => void): () => void
  signIn(): Promise<void>
  /** Sign in with an ID token from Google's own button (Supabase only; the demo has none). */
  signInWithGoogleToken?(token: string, nonce: string): Promise<void>
  signOut(): Promise<void>

  getForm(): Promise<OrderForm>
  /** The open round's look ('tees' when unknown). Works before sign-in. */
  getLook(): Promise<ThemeId>
  /** The open round's order deadline (ISO) for the countdown, or null. Works before sign-in; never throws. */
  getDeadline(): Promise<string | null>
  /** A short-lived link to a private file (QR image, product photo, own screenshot). */
  fileUrl(bucket: Bucket, path: string): Promise<string>
  /** Uploads the (already compressed) screenshot into the student's own folder; returns its path. */
  uploadScreenshot(userId: string, file: Blob): Promise<string>
  submitOrder(args: {
    campaignId: string
    details: StudentDetails
    items: CartItem[]
    payment: { qr_id: string; txn_id: string; screenshot_path: string }
  }): Promise<SubmitResult>
  myOrders(): Promise<MyOrder[]>
  /** The other QRs in MART's rotation, next ones first ("this QR doesn't work"). */
  otherQrs(): Promise<PaymentQr[]>

  admin: {
    state(): Promise<AdminState>
    setOpen(campaignId: string, open: boolean): Promise<void>
    saveRound(campaignId: string, patch: Partial<Omit<AdminFormRound, 'campaign_id' | 'is_open'>>): Promise<void>
    saveProduct(productId: string, patch: ProductPatch): Promise<void>
    /** Uploads into form-assets; returns the path. */
    uploadAsset(folder: 'qr' | 'products', file: Blob): Promise<string>
    addQr(q: { payee_name: string; upi_id: string | null; image_path: string }): Promise<void>
    /** null = no live QR (students can't pay until one is live) */
    setActiveQr(id: string | null): Promise<void>
    /** delete a QR that isn't live (payments keep their own copy of who was paid) */
    deleteQr(id: string): Promise<void>
    /** The QRs that rotate, in order: the live one moves on after 10 orders each in round 1, then 5 each. */
    setQrRotation(ids: string[]): Promise<void>
    qrRotation(): Promise<QrRotation>
    /** MART super admin? Only they can change a round's theme. */
    isSuper(): Promise<boolean>
    setTheme(campaignId: string, theme: ThemeId): Promise<void>
    /** The round's discount: the percentage and the email IDs that get it. */
    discounts(campaignId: string): Promise<DiscountList>
    /** Replace the round's discount list and listed emails' item limit; returns how many emails are on it. */
    saveDiscounts(campaignId: string, pct: number, emails: string[], maxItems: number, prices: Record<string, number>): Promise<number>
    /** The round's special per-person discounts. */
    specialDiscounts(campaignId: string): Promise<SpecialDiscount[]>
    /** Add or change one person's special discount; offInr null removes it. */
    saveSpecialDiscount(campaignId: string, email: string, offInr: number | null, maxItems: number, note: string | null): Promise<void>
  }
}

/** Turns database / network errors into a sentence a student can act on. */
export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  if (/failed to fetch|network/i.test(msg)) return 'No internet connection. Check it and try again.'
  if (/JWT|not authenticated|Sign in/i.test(msg)) return 'Please sign in again with your @mdi.ac.in or @mandevian.com Google account.'
  if (/payload too large|exceeded the maximum allowed size/i.test(msg)) return 'That image is too big. Try a smaller screenshot.'
  if (/mime type|invalid_mime/i.test(msg)) return 'Upload a JPG, PNG or WebP image.'
  return msg
}
