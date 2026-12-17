// Form admins (1-2 people, added by a MART super admin): open/close the form, products shown,
// prices, sizes, photos, and the live payment QR. Orders themselves are handled in MART Orders.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Choice, Field, Spinner, useApi, useFileUrl, useToast } from '../components/ui'
import { friendlyError } from '../lib/api'
import { swatch } from '../lib/colours'
import { clampBox, cropImage, startBox, type Box } from '../lib/crop'
import { THEMES, THEME_IDS, resolveTheme, type ThemeId } from '../lib/theme'
import type { AdminProduct, AdminQr, AdminRound, AdminState, QrRotation, SpecialDiscount } from '../lib/types'
import { inr } from '../lib/validate'
import { deadlineText, fromLocalInput, toLocalInput } from '../lib/countdown'
import { discountedPrice, parseEmails, percentOff } from '../lib/discount'

export default function Admin({ onLook }: { onLook(): void }) {
  const api = useApi()
  const toast = useToast()
  const [state, setState] = useState<AdminState | null>(null)
  const [isSuper, setIsSuper] = useState(false)
  useEffect(() => {
    api.admin.isSuper().then(setIsSuper, () => setIsSuper(false))
  }, [api])
  const [error, setError] = useState<string | null>(null)
  const [roundId, setRoundId] = useState<string>('')
  const [rot, setRot] = useState<QrRotation | null>(null)

  const load = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([api.admin.state(), api.admin.qrRotation()])
      setState(s)
      setRot(r)
      setRoundId((r) => r || s.rounds.find((x) => x.form?.is_open)?.campaign_id || s.rounds[0]?.campaign_id || '')
    } catch (e) {
      setError(friendlyError(e))
    }
  }, [api])
  useEffect(() => void load(), [load])

  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn()
      toast(done)
      await load()
    } catch (e) {
      toast(friendlyError(e))
    }
  }

  if (error) return <section className="admin"><div className="empty-box"><p className="error" role="alert">{error}</p><button type="button" className="btn ghost" onClick={() => { setError(null); void load() }}>Try again</button></div></section>
  if (!state) return <Spinner label="Loading settings…" />
  const round = state.rounds.find((r) => r.campaign_id === roundId)
  const rotation = state.qrs.filter((q) => q.rotation_pos != null).sort((a, b) => a.rotation_pos! - b.rotation_pos!)

  return (
    <section className="admin">
      <header className="step-head">
        <h1>Form settings</h1>
        <p className="lede">These change only what the form shows. Products, prices and sizes are set in MART Orders (Products page); the form reads them from there.</p>
      </header>

      <Field label="Sales round">
          {(a) => <select {...a} className="input" value={roundId} onChange={(e) => setRoundId(e.target.value)}>
          {state.rounds.map((r) => (
            <option key={r.campaign_id} value={r.campaign_id}>{r.name}{r.form?.is_open ? ' (open)' : ''}</option>
          ))}
        </select>}
        </Field>

      <div className="admin-grid">
        <div className="admin-col">
          <h2>Round</h2>
          {round && <RoundCard round={round} run={run} />}
          {round && <DiscountCard key={round.campaign_id} round={round} />}
          {round && <SpecialDiscountCard key={`special-${round.campaign_id}`} round={round} />}
          {round && <LookCard round={round} isSuper={isSuper} run={run} onLook={onLook} />}
          <h2>Payment QR</h2>
          <p className="note">One QR is live at a time. QRs in the rotation take turns by themselves: 10 orders each in round 1, then 5 each from round 2 on. Students whose QR doesn&apos;t work can switch to another QR in the rotation. Orders started on a QR taken down still go through for 2 hours. A QR that isn&apos;t live can be deleted.</p>
          {rot && rotation.length > 0 && <p className="fineprint">Round {rot.round} · the live QR has had {rot.used} of its {rot.cap} orders.</p>}
          {state.qrs.length > 0 && (
            // its own scroll area, so "Take the live QR down" and "Add a QR" stay in reach however many QRs there are
            <div className="qr-list" tabIndex={0} aria-label={`Payment QRs (${state.qrs.length})`}>
              {[...rotation, ...state.qrs.filter((q) => q.rotation_pos == null)].map((q) => <QrRow key={q.id} q={q} rotation={rotation} run={run} />)}
            </div>
          )}
          {state.qrs.some((q) => q.active) && (
            <button type="button" className="btn ghost" onClick={() => void run(() => api.admin.setActiveQr(null), 'No QR is live now')}>Take the live QR down</button>
          )}
          <AddQr run={run} />
        </div>
        <div className="admin-col">
          <h2>Products</h2>
          {round && round.products.length === 0 && <p className="note">This round has no products yet. Add them in MART Orders → Products.</p>}
          {round?.products.map((p) => <ProductCard key={p.id} p={p} run={run} />)}
        </div>
      </div>
    </section>
  )
}

type Run = (fn: () => Promise<unknown>, done: string) => Promise<void>

/** The round's look on the order form. Only MART super admins can change it (the database checks too). */
function LookCard({ round, isSuper, run, onLook }: { round: AdminRound; isSuper: boolean; run: Run; onLook(): void }) {
  const api = useApi()
  const current = resolveTheme(round.form?.theme).id
  return (
    <div className="card stack look-card">
      <div className="row-between">
        <b>Look on the form</b>
        <span className="badge">{THEMES[current].label}</span>
      </div>
      {isSuper ? (
        <>
          <Choice<ThemeId> legend="Theme" hideLegend variant="seg" options={THEME_IDS} value={current}
            render={(id) => THEMES[id].label}
            onChange={(id) => void run(async () => {
              await api.admin.setTheme(round.campaign_id, id)
              onLook()
            }, `The form now uses ${THEMES[id].label}`)} />
          <p className="note">Changes colours, words and the garment drawing for everyone ordering in this round, straight away. Only MART super admins see this.</p>
        </>
      ) : (
        <p className="note">Set by MART super admins.</p>
      )}
    </div>
  )
}

/** A discount for listed email IDs (e.g. MART members). Whoever signs in with one sees and pays less;
 *  the database checks the signed-in email when the order is sent. */
function DiscountCard({ round }: { round: AdminRound }) {
  const api = useApi()
  const toast = useToast()
  const [pct, setPct] = useState(10)
  const [maxItems, setMaxItems] = useState(2)
  const [text, setText] = useState('')
  // member prices typed per full price ('' = use the percentage)
  const [mp, setMp] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState<{ pct: number; maxItems: number; emails: string[]; prices: Record<string, number> } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    api.admin.discounts(round.campaign_id).then(
      (d) => {
        if (!live) return
        const pr = d.prices ?? {}
        setPct(d.pct); setMaxItems(d.max_items ?? 2); setText(d.emails.join('\n'))
        setMp(Object.fromEntries(Object.entries(pr).map(([k, v]) => [k, String(v)])))
        setSaved({ pct: d.pct, maxItems: d.max_items ?? 2, emails: d.emails, prices: pr })
      },
      (e) => { if (live) setErr(friendlyError(e)) })
    return () => { live = false }
  }, [api, round.campaign_id])

  const emails = parseEmails(text)
  const pctOk = Number.isInteger(pct) && pct >= 1 && pct <= 90
  const maxOk = Number.isInteger(maxItems) && maxItems >= 1 && maxItems <= 6
  // this round's full prices (e.g. ₹1,199 non-zip, ₹1,299 zip): each can have its own member price
  const fulls = [...new Set(round.products.map((p) => p.price_inr))].filter((p) => p > 0).sort((a, b) => a - b)
  const typed = (full: number) => (mp[String(full)] ?? '').trim()
  const priceErr = (full: number) => {
    const t = typed(full)
    if (!t) return null
    return /^\d+$/.test(t) && Number(t) >= 1 && Number(t) < full ? null : `Whole rupees, below ${inr(full)}`
  }
  const prices: Record<string, number> = Object.fromEntries(fulls.filter((f) => typed(f) && !priceErr(f)).map((f) => [String(f), Number(typed(f))]))
  // a member price kept for a full price no longer in this round stays as it was
  for (const [k, v] of Object.entries(saved?.prices ?? {})) if (!fulls.includes(Number(k))) prices[k] = v
  const pricesOk = fulls.every((f) => !priceErr(f))
  const samePrices = (a: Record<string, number>, b: Record<string, number>) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
  const dirty = !!saved && (pct !== saved.pct || maxItems !== saved.maxItems || emails.join('\n') !== saved.emails.join('\n') || !samePrices(prices, saved.prices))
  const paid = (full: number) => (typed(full) && !priceErr(full) ? Number(typed(full)) : pctOk ? discountedPrice(full, pct) : full)
  const save = async () => {
    if (!pctOk) return toast('The discount must be between 1% and 90%')
    if (!maxOk) return toast('Discounted items per order must be between 1 and 6')
    if (!pricesOk) return toast('Fix the member prices: whole rupees, below the full price')
    setBusy(true)
    try {
      const n = await api.admin.saveDiscounts(round.campaign_id, pct, emails, maxItems, prices)
      setSaved({ pct, maxItems, emails, prices })
      setText(emails.join('\n'))
      toast(n ? `${n} ${n === 1 ? 'email gets' : 'emails get'} the member price` : 'Discount list cleared: everyone pays the full price')
    } catch (e) {
      toast(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card stack discount-card">
      <div className="row-between">
        <b>MART member discount</b>
        <span className={saved?.emails.length ? 'badge ok' : 'badge'}>{saved ? (saved.emails.length ? `${saved.emails.length} ${saved.emails.length === 1 ? 'member' : 'members'}` : 'Off') : '…'}</span>
      </div>
      {err ? <p className="error" role="alert">{err}</p> : !saved ? <p className="note">Loading…</p> : (
        <>
          <p className="note">Anyone who signs in with one of these Google accounts pays the discounted price on up to {maxOk ? maxItems : '…'} {maxItems === 1 ? 'item' : 'items'} per order; any more are at the full price.</p>
          <div className="two">
            <Field label="Discount (%)">
              {(a) => <input {...a} className="input" type="number" min={1} max={90} value={Number.isNaN(pct) ? '' : pct} onChange={(e) => setPct(e.target.valueAsNumber)} />}
            </Field>
            <Field label="Discounted items per order">
              {(a) => <input {...a} className="input" type="number" min={1} max={6} value={Number.isNaN(maxItems) ? '' : maxItems} onChange={(e) => setMaxItems(e.target.valueAsNumber)} />}
            </Field>
          </div>
          {fulls.length > 0 && (
            <div className="member-prices">
              {fulls.map((full) => (
                <Field key={full} label={fulls.length > 1 ? `Discounted price (${inr(full)} items)` : 'Discounted price'} error={priceErr(full)}
                  hint={`${inr(full)} → ${inr(paid(full))} · ${percentOff(full, paid(full), pctOk ? pct : 0)}% off${typed(full) ? '' : ' (blank: from the %)'}`}>
                  {(a) => <input {...a} className="input" inputMode="numeric" placeholder={pctOk ? String(discountedPrice(full, pct)) : ''}
                    value={mp[String(full)] ?? ''} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setMp((m) => ({ ...m, [String(full)]: v })) }} />}
                </Field>
              ))}
            </div>
          )}
          <Field label="MART members' email IDs" hint={`One per line (or separated by commas). ${emails.length} ${emails.length === 1 ? 'email' : 'emails'}.`}>
            {(a) => <textarea {...a} className="input" rows={5} spellCheck={false} autoCapitalize="off" placeholder={'name.pgdm26@mdi.ac.in\nanother.pgdm25@mdi.ac.in'}
              value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <button type="button" className="btn ghost" onClick={() => void save()} disabled={busy || !dirty}>{busy ? 'Saving…' : dirty ? 'Save discount list' : 'Saved'}</button>
        </>
      )}
    </div>
  )
}

/** A fixed ₹ off per item for one person (e.g. ₹100 on up to 2 items). Tied to their Google sign-in, so it
 *  can't be shared like a coupon; it replaces the member price for them. The database checks it on each order. */
function SpecialDiscountCard({ round }: { round: AdminRound }) {
  const api = useApi()
  const toast = useToast()
  const [list, setList] = useState<SpecialDiscount[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [off, setOff] = useState('')
  const [maxItems, setMaxItems] = useState(2)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.admin.specialDiscounts(round.campaign_id).then(setList, (e) => setErr(friendlyError(e))), [api, round.campaign_id])
  useEffect(() => { void load() }, [load])

  const e = email.trim().toLowerCase()
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)
  const offOk = /^\d+$/.test(off) && Number(off) >= 1
  const maxOk = Number.isInteger(maxItems) && maxItems >= 1 && maxItems <= 6
  const save = async (to: string, offInr: number | null, max: number, n: string | null, done: string) => {
    setBusy(true)
    try {
      await api.admin.saveSpecialDiscount(round.campaign_id, to, offInr, max, n)
      await load()
      toast(done)
      return true
    } catch (x) {
      toast(friendlyError(x))
      return false
    } finally {
      setBusy(false)
    }
  }
  const add = async () => {
    if (!emailOk) return toast('Enter the person’s email ID')
    if (!offOk) return toast('Enter the ₹ off per item, in whole rupees')
    if (!maxOk) return toast('Discounted items must be between 1 and 6')
    const existed = list?.some((s) => s.email === e)
    if (await save(e, Number(off), maxItems, note.trim() || null, existed ? `Updated the discount for ${e}` : `${e} gets ${inr(Number(off))} off`)) {
      setEmail(''); setOff(''); setMaxItems(2); setNote('')
    }
  }

  return (
    <div className="card stack discount-card">
      <div className="row-between">
        <b>Special discounts</b>
        <span className={list?.length ? 'badge ok' : 'badge'}>{list ? (list.length ? `${list.length} ${list.length === 1 ? 'person' : 'people'}` : 'None') : '…'}</span>
      </div>
      {err ? <p className="error" role="alert">{err}</p> : !list ? <p className="note">Loading…</p> : (
        <>
          <p className="note">A fixed amount off for one person, e.g. ₹100 off on up to 2 items. Only that Google account gets it, so it can’t be passed on like a code. It replaces the MART member price for them; after their items they pay the full price.</p>
          {list.map((s) => (
            <div key={s.email} className="row-between">
              <div>
                <div>{s.email}</div>
                <div className="fineprint">{inr(s.off_inr)} off each, on up to {s.max_items} {s.max_items === 1 ? 'item' : 'items'}{s.note ? ` · ${s.note}` : ''}</div>
              </div>
              <button type="button" className="btn ghost" disabled={busy}
                onClick={() => { if (window.confirm(`Remove ${s.email}'s special discount? Orders already placed keep their price.`)) void save(s.email, null, s.max_items, null, `Removed the discount for ${s.email}`) }}>
                Remove
              </button>
            </div>
          ))}
          <Field label="Email ID" hint="The Google account they sign in with. Adding someone already listed changes their discount.">
            {(a) => <input {...a} className="input" type="email" spellCheck={false} autoCapitalize="off" placeholder="name.pgdm26@mdi.ac.in" value={email} onChange={(x) => setEmail(x.target.value)} />}
          </Field>
          <div className="two">
            <Field label="₹ off per item">
              {(a) => <input {...a} className="input" inputMode="numeric" placeholder="100" value={off} onChange={(x) => setOff(x.target.value.replace(/\D/g, '').slice(0, 6))} />}
            </Field>
            <Field label="On up to (items)">
              {(a) => <input {...a} className="input" type="number" min={1} max={6} value={Number.isNaN(maxItems) ? '' : maxItems} onChange={(x) => setMaxItems(x.target.valueAsNumber)} />}
            </Field>
          </div>
          <Field label="Note (optional)" hint="Why they get it, for the team">
            {(a) => <input {...a} className="input" maxLength={200} value={note} onChange={(x) => setNote(x.target.value)} />}
          </Field>
          <button type="button" className="btn ghost" onClick={() => void add()} disabled={busy || !email.trim() || !off}>{busy ? 'Saving…' : 'Add discount'}</button>
        </>
      )}
    </div>
  )
}

function RoundCard({ round, run }: { round: AdminRound; run: Run }) {
  const api = useApi()
  const f = round.form
  const [title, setTitle] = useState(f?.title ?? '')
  const [intro, setIntro] = useState(f?.intro ?? '')
  const [cap, setCap] = useState(f?.item_cap ?? 6)
  const [nameMax, setNameMax] = useState(f?.name_max ?? 12)
  const [teamOnly, setTeamOnly] = useState(f?.team_only ?? false)
  const [deadline, setDeadline] = useState(toLocalInput(f?.closes_at))
  // the database has the deadline column once it sends closes_at (even as null)
  const canDeadline = !!f && 'closes_at' in f
  useEffect(() => {
    setDeadline(toLocalInput(round.form?.closes_at))
    setTeamOnly(round.form?.team_only ?? false)
    setTitle(round.form?.title ?? '')
    setIntro(round.form?.intro ?? '')
    setCap(round.form?.item_cap ?? 6)
    setNameMax(round.form?.name_max ?? 12)
  }, [round])
  const open = !!f?.is_open
  return (
    <div className="card stack">
      <div className="row-between">
        <div>
          <b>{round.name}</b>
          <div className="fineprint">{round.orders} order{round.orders === 1 ? '' : 's'} from the form</div>
        </div>
        <span className={open ? 'badge ok' : 'badge'}>{open ? (f?.team_only ? 'Open · team only' : 'Open') : 'Closed'}</span>
      </div>
      <button type="button" className={`btn ${open ? 'ghost' : 'primary'}`}
        onClick={() => void run(() => api.admin.setOpen(round.campaign_id, !open), open ? 'Form closed' : 'Form open (any other round was closed)')}>
        {open ? 'Close the form' : 'Open the form for this round'}
      </button>
      <label className="toggle">
        <input type="checkbox" checked={teamOnly} onChange={(e) => setTeamOnly(e.target.checked)} /> MART team only
      </label>
      <p className="note">
        {teamOnly
          ? 'Only people on the MART team list (MART Orders → Team) can see and order in this round, e.g. for a members’ price. Everyone else sees “open for the MART team only”.'
          : 'Anyone with an @mdi.ac.in or @mandevian.com account can order in this round.'}
      </p>
      <Field label="Title on the form" hint={`Empty = “${round.name}”`}>
          {(a) => <input {...a} className="input" value={title} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
      <Field label="Note under the title" hint="e.g. when orders close, where to collect">
          {(a) => <textarea {...a} className="input" rows={2} value={intro} onChange={(e) => setIntro(e.target.value)} />}
        </Field>
      <Field label="Order deadline (India time)"
        hint={!f ? 'Save the round settings once, then set the deadline.' : !canDeadline ? 'Needs the database update (migration 20261213150000) first.'
          : deadline ? `Students see a countdown to ${deadlineText(fromLocalInput(deadline) ?? '')} beside the ${round.form?.theme === 'hoodies' ? 'hoodie' : 'shirt'}. The form doesn’t close by itself: close it here.`
          : 'Empty = no countdown.'}>
        {(a) => (
          <div className="row" style={{ gap: 8 }}>
            <input {...a} className="input" type="datetime-local" value={deadline} disabled={!canDeadline} onChange={(e) => setDeadline(e.target.value)} />
            {deadline && <button type="button" className="btn ghost sm" onClick={() => setDeadline('')}>Clear</button>}
          </div>
        )}
      </Field>
      <div className="two">
        <Field label="Items per order (max 6)">
          {(a) => <input {...a} className="input" type="number" min={1} max={6} value={cap} onChange={(e) => setCap(Number(e.target.value))} />}
        </Field>
        <Field label="Letters in back name">
          {(a) => <input {...a} className="input" type="number" min={1} max={30} value={nameMax} onChange={(e) => setNameMax(Number(e.target.value))} />}
        </Field>
      </div>
      <button type="button" className="btn ghost"
        onClick={() => void run(() => api.admin.saveRound(round.campaign_id, {
          title: title.trim() || null, intro: intro.trim() || null, team_only: teamOnly, item_cap: Math.min(6, Math.max(1, cap || 6)), name_max: Math.min(30, Math.max(1, nameMax || 12)),
          // only sent once the database has the column, so saving works before the update too
          ...(canDeadline ? { closes_at: fromLocalInput(deadline) } : {}),
        }), 'Saved')}>
        Save round settings
      </button>
    </div>
  )
}

function ProductCard({ p, run }: { p: AdminProduct; run: Run }) {
  const api = useApi()
  const toast = useToast()
  const [desc, setDesc] = useState(p.form?.description ?? '')
  const [shown, setShown] = useState(p.form?.shown ?? false)
  const [customOk, setCustomOk] = useState(p.form?.allow_custom_size ?? false)
  const [photos, setPhotos] = useState<string[]>(p.form?.photo_paths ?? [])
  const photo = useFileUrl('form-assets', photos[0])

  return (
    <div className="card stack">
      <div className="row-between">
        <span className="row"><i className="dot" style={{ background: swatch(p.colour).base }} /> <b>{p.name}</b></span>
        <span className="fineprint">{p.ordered} ordered</span>
      </div>
      <label className="toggle"><input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} /> Show on the form</label>
      <dl className="kv readonly">
        <div><dt>Price</dt><dd>{inr(p.price_inr)}</dd></div>
        <div><dt>Sizes</dt><dd>{p.sizes.join(' · ') || '—'}</dd></div>
        <div><dt /><dd className="fineprint">Read-only here. Change in MART Orders → Products</dd></div>
      </dl>
      <label className="toggle"><input type="checkbox" checked={customOk} onChange={(e) => setCustomOk(e.target.checked)} /> Allow “my size isn't listed”</label>
      <Field label="Description">
          {(a) => <textarea {...a} className="input" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} />}
        </Field>
      <div className="row">
        {photo && <img className="thumb" src={photo} alt="" />}
        <label className="upload sm">
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              setPhotos([await api.admin.uploadAsset('products', f)])
              toast('Photo uploaded. Save to use it.')
            } catch (err) {
              toast(friendlyError(err))
            }
          }} />
          {photos.length ? 'Replace photo' : 'Add photo'}
        </label>
        {photos.length > 0 && <button type="button" className="link" onClick={() => setPhotos([])}>Remove photo</button>}
      </div>
      <button type="button" className="btn ghost"
        onClick={() => void run(() => api.admin.saveProduct(p.id, { shown, description: desc.trim() || null, allow_custom_size: customOk, photo_paths: photos }), 'Saved')}>
        Save form settings
      </button>
    </div>
  )
}

function QrRow({ q, rotation, run }: { q: AdminQr; rotation: AdminQr[]; run: Run }) {
  const api = useApi()
  const img = useFileUrl('form-assets', q.image_path)
  return (
    <div className={`card row qr-row ${q.active ? 'live' : ''}`}>
      {img ? <img className="thumb" src={img} alt={`QR for ${q.payee_name}`} /> : <span className="thumb" />}
      <div className="grow qr-info">
        <b>{q.payee_name}</b>
        <div className="fineprint">{q.upi_id ?? 'No UPI ID'}</div>
        {q.rotation_pos != null && <div className="fineprint">Rotation #{q.rotation_pos}</div>}
      </div>
      <div className="row qr-actions">
        {q.rotation_pos == null
          ? <button type="button" className="btn ghost sm" onClick={() => void run(() => api.admin.setQrRotation([...rotation.map((x) => x.id), q.id]), `${q.payee_name}'s QR is #${rotation.length + 1} in the rotation`)}>Add to rotation</button>
          : <button type="button" className="btn ghost sm" onClick={() => void run(() => api.admin.setQrRotation(rotation.filter((x) => x.id !== q.id).map((x) => x.id)), `${q.payee_name}'s QR is out of the rotation`)}>Remove from rotation</button>}
        {q.active ? <span className="badge ok">Live</span> : (
          <>
            <button type="button" className="btn ghost sm" onClick={() => void run(() => api.admin.setActiveQr(q.id), `${q.payee_name}'s QR is live`)}>Make live</button>
            <button type="button" className="btn ghost sm danger"
              onClick={() => {
                const recent = q.deactivated_at && Date.now() - Date.parse(q.deactivated_at) < 2 * 3600e3
                const msg = `Delete ${q.payee_name}'s QR? This can't be undone.`
                  + (recent ? ' It was taken down less than 2 hours ago: students who paid to it and haven\'t sent the form yet won\'t be able to send it.' : '')
                if (!window.confirm(msg)) return
                void run(() => api.admin.deleteQr(q.id), `${q.payee_name}'s QR deleted`)
              }}>Delete</button>
          </>
        )}
      </div>
    </div>
  )
}

function AddQr({ run }: { run: Run }) {
  const api = useApi()
  const toast = useToast()
  const [name, setName] = useState('')
  const [upi, setUpi] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  return (
    <div className="card stack">
      <b>Add a QR</b>
      <Field label="Whose QR (shown to students, saved as “paid to”)">
          {(a) => <input {...a} className="input" value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
      <Field label="UPI ID (optional, for the “Pay with UPI app” buttons)">
          {(a) => <input {...a} className="input mono" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@okhdfcbank" />}
        </Field>
      <label className="upload">
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setBox(null); setFile(e.target.files?.[0] ?? null) }} />
        {file ? 'Choose a different image' : 'Choose the QR image'}
      </label>
      {file && <QrCrop file={file} box={box} onBox={setBox} />}
      <button type="button" className="btn ghost" onClick={() => {
        if (!name.trim() || !file || !box) return toast('Give a name and the QR image.')
        if (upi.trim() && !/^[\w.-]+@[\w.-]+$/.test(upi.trim())) return toast('That UPI ID looks wrong (name@bank).')
        void run(async () => {
          const path = await api.admin.uploadAsset('qr', await cropImage(file, box))
          await api.admin.addQr({ payee_name: name.trim(), upi_id: upi.trim() || null, image_path: path })
          setName('')
          setUpi('')
          setFile(null)
          setBox(null)
        }, 'QR added. Make it live when you want students to use it.')
      }}>Add QR</button>
    </div>
  )
}

/** Square crop over the picked image: students see the QR as a square, so cut out just the code. */
function QrCrop({ file, box, onBox }: { file: File; box: Box | null; onBox(b: Box): void }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  const img = useRef<HTMLImageElement>(null)
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null)

  function drag(e: React.PointerEvent<HTMLElement>, mode: 'move' | 'size') {
    if (!box || !nat || !img.current) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget
    const k = nat.w / img.current.getBoundingClientRect().width // screen px → image px
    const sx = e.clientX
    const sy = e.clientY
    const b = box
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) * k
      const dy = (ev.clientY - sy) * k
      onBox(clampBox(mode === 'move' ? { ...b, x: b.x + dx, y: b.y + dy } : { ...b, size: b.size + Math.max(dx, dy) }, nat.w, nat.h))
    }
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  function key(e: React.KeyboardEvent) {
    if (!box || !nat) return
    const step = Math.max(1, Math.round(Math.min(nat.w, nat.h) / 100))
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    onBox(clampBox(e.shiftKey ? { ...box, size: box.size + d[0] - d[1] } : { ...box, x: box.x + d[0], y: box.y + d[1] }, nat.w, nat.h))
  }

  return (
    <div className="stack">
      <p className="fineprint" id="crop-hint">Drag the square over just the QR code, edge to edge, leaving out names, logos and the rest of the screenshot. Drag the corner to resize. Keyboard: arrows move, Shift + arrows resize.</p>
      <div className="crop">
        <img ref={img} src={url} alt="The image you picked" draggable={false}
          onLoad={(e) => { const w = e.currentTarget.naturalWidth, h = e.currentTarget.naturalHeight; setNat({ w, h }); onBox(startBox(w, h)) }} />
        {box && nat && (
          <div className="crop-box" role="group" tabIndex={0} aria-label="QR crop area" aria-describedby="crop-hint"
            style={{ left: `${(box.x / nat.w) * 100}%`, top: `${(box.y / nat.h) * 100}%`, width: `${(box.size / nat.w) * 100}%`, height: `${(box.size / nat.h) * 100}%` }}
            onPointerDown={(e) => drag(e, 'move')} onKeyDown={key}>
            <span className="crop-handle" onPointerDown={(e) => drag(e, 'size')} />
          </div>
        )}
      </div>
    </div>
  )
}
