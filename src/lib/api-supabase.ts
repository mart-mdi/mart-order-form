import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Api } from './api'
import { clearDrafts } from './order'
import { resolveTheme } from './theme'
import type { AdminState, DiscountList, MyOrder, SpecialDiscount, OrderForm, PaymentQr, QrRotation, SubmitResult } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Publishable (anon) key: public by design. Students have no table rights; they use RPCs.
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

function client(): SupabaseClient {
  if (!url || !key) throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY are not set (see .env.example)')
  if (key.startsWith('sb_secret_')) throw new Error('A secret Supabase key must never be used in the browser')
  return createClient(url, key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'mart-order-form-auth' },
  })
}

function ok<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error
  return res.data
}

const ext = (b: Blob) => (b.type === 'image/png' ? 'png' : b.type === 'image/webp' ? 'webp' : 'jpg')
const rand = () => Math.random().toString(36).slice(2, 8)

export function createSupabaseApi(): Api {
  const sb = client()

  return {
    mode: 'supabase',

    async getUser() {
      const { data } = await sb.auth.getSession()
      const u = data.session?.user
      return u ? { id: u.id, email: (u.email ?? '').toLowerCase() } : null
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb())
      return () => data.subscription.unsubscribe()
    },

    async signIn() {
      const redirectTo = window.location.origin + import.meta.env.BASE_URL
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, queryParams: { prompt: 'select_account' } },
      })
      if (error) throw error
    },

    async signInWithGoogleToken(token, nonce) {
      const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token, nonce })
      if (error) throw error
    },

    async signOut() {
      try {
        clearDrafts(localStorage)
      } catch {
        /* storage blocked: nothing to clear */
      }
      await sb.auth.signOut()
    },

    async getLook() {
      // a failed check (e.g. a network blip on coming back from the UPI app) throws, so the page keeps the
      // look it already has instead of switching to the T-shirt look
      const { data, error } = await sb.rpc('form_look')
      if (error) throw error
      return resolveTheme(data).id
    },

    async getDeadline() {
      // for the sign-in page; signed-out visitors may read it from 20261213160000 (before that: none shown)
      const { data, error } = await sb.rpc('form_deadline')
      return error ? null : ((data as string | null) ?? null)
    },

    async getForm() {
      const [form, deadline] = await Promise.all([sb.rpc('get_order_form'), sb.rpc('form_deadline')])
      const f = ok(form) as OrderForm
      // the countdown is extra: a database without form_deadline() (or any hiccup) just shows none
      if (f.round) f.round.closes_at = deadline.error ? null : ((deadline.data as string | null) ?? null)
      return f
    },

    async fileUrl(bucket, path) {
      const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 3600)
      if (error) throw error
      return data.signedUrl
    },

    async uploadScreenshot(userId, file) {
      const path = `${userId}/${Date.now()}-${rand()}.${ext(file)}`
      const res = await sb.storage.from('payment-screenshots').upload(path, file, { contentType: file.type, upsert: false })
      // the database allows 10 screenshot uploads per student per 24 hours
      if (res.error && /row-level security|unauthorized/i.test(res.error.message)) {
        throw new Error("You've uploaded 10 screenshots in the last 24 hours. Use one you already picked, try again tomorrow, or contact MART.")
      }
      ok(res)
      return path
    },

    async submitOrder({ campaignId, details, items, payment }) {
      return ok(
        await sb.rpc('submit_order', {
          p_campaign_id: campaignId,
          p_details: details,
          p_items: items.map(({ product_id, size, print_name, print_batch }) => ({ product_id, size, print_name, print_batch })),
          p_payment: payment,
        }),
      ) as SubmitResult
    },

    async myOrders() {
      return ok(await sb.rpc('my_orders')) as MyOrder[]
    },

    async otherQrs() {
      return ok(await sb.rpc('form_other_qrs')) as PaymentQr[]
    },

    admin: {
      async state() {
        return ok(await sb.rpc('form_admin_state')) as AdminState
      },
      async setOpen(campaignId, open) {
        ok(await sb.rpc('form_admin_set_open', { p_campaign_id: campaignId, p_open: open }))
      },
      async saveRound(campaignId, patch) {
        ok(await sb.from('form_rounds').upsert({ campaign_id: campaignId, ...patch }, { onConflict: 'campaign_id' }))
      },
      async saveProduct(productId, patch) {
        ok(await sb.rpc('form_admin_save_product', { p_product_id: productId, p: patch }))
      },
      async uploadAsset(folder, file) {
        const path = `${folder}/${Date.now()}-${rand()}.${ext(file)}`
        ok(await sb.storage.from('form-assets').upload(path, file, { contentType: file.type, upsert: false }))
        return path
      },
      async addQr(q) {
        ok(await sb.from('form_payment_qrs').insert(q))
      },
      async setActiveQr(id) {
        ok(await sb.rpc('form_admin_set_active_qr', { p_qr_id: id }))
      },
      async deleteQr(id) {
        // only a QR that isn't live; the row policy already lets a form admin delete
        const { data, error } = await sb.from('form_payment_qrs').delete().eq('id', id).eq('active', false).select('id')
        if (error) throw error
        if (!data?.length) throw new Error('Take this QR down before deleting it.')
      },
      async setQrRotation(ids) {
        ok(await sb.rpc('form_admin_set_qr_rotation', { p_ids: ids }))
      },
      async qrRotation() {
        return ok(await sb.rpc('form_admin_qr_rotation')) as QrRotation
      },
      async isSuper() {
        const { data, error } = await sb.rpc('is_super')
        return !error && data === true
      },
      async setTheme(campaignId, theme) {
        ok(await sb.rpc('form_set_theme', { p_campaign_id: campaignId, p_theme: theme }))
      },
      async discounts(campaignId) {
        const { data, error } = await sb.rpc('form_admin_discounts', { p_campaign_id: campaignId })
        // before 20261214120000_form_discounts.sql is run: say so instead of a database error
        if (error && /form_admin_discounts|function|schema cache/i.test(error.message)) throw new Error('Discounts need the 20261214120000 database update (MART Orders). Ask whoever runs Supabase to apply it.')
        if (error) throw error
        return data as DiscountList
      },
      async saveDiscounts(campaignId, pct, emails, maxItems, prices) {
        const { data, error } = await sb.rpc('form_admin_set_discounts', { p_campaign_id: campaignId, p_pct: pct, p_emails: emails, p_max_items: maxItems, p_prices: prices })
        // before 20261214150000_form_member_prices.sql is run: say so instead of a database error
        if (error && /form_admin_set_discounts|schema cache/i.test(error.message)) throw new Error('Member prices need the 20261214150000 database update (MART Orders). Ask whoever runs Supabase to apply it.')
        if (error) throw error
        return data as number
      },
      async specialDiscounts(campaignId) {
        const { data, error } = await sb.rpc('form_admin_special_discounts', { p_campaign_id: campaignId })
        // before 20261217120000_form_special_discounts.sql is run: say so instead of a database error
        if (error && /form_admin_special_discounts|schema cache/i.test(error.message)) throw new Error('Special discounts need the 20261217120000 database update (MART Orders). Ask whoever runs Supabase to apply it.')
        if (error) throw error
        return data as SpecialDiscount[]
      },
      async saveSpecialDiscount(campaignId, email, offInr, maxItems, note) {
        ok(await sb.rpc('form_admin_set_special_discount', { p_campaign_id: campaignId, p_email: email, p_off_inr: offInr, p_max_items: maxItems, p_note: note }))
      },
    },
  }
}
