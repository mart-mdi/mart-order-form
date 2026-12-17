import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import sizeChart from '../assets/Images/Size Chart Boxy.jpeg'
import type { ShirtView } from '../components/ShirtStage'
import SpinGarment from '../components/SpinGarment'
import Snow from '../components/Snow'
import { Choice, Field, Sheet, useFileUrl, useToast } from '../components/ui'
import { swatch } from '../lib/colours'
import { percentOff } from '../lib/discount'
import { NO_BATCH, OTHER_BATCH, OWN_PREFIX, isOwnBatch, itemCap, lineErrors, linePrices, linesTotal, newLine, pickProduct, type Draft, type Line, type LineErrors } from '../lib/order'
import Countdown from '../components/Countdown'
import { optionsNote, styleOf, stylesOn, type Style } from '../lib/style'
import { useTheme } from '../lib/theme'
import type { OrderForm } from '../lib/types'
import { cleanPrintName, customSizeError, inr } from '../lib/validate'
import BagList from './BagList'

const TABS = ['Style', 'Colour', 'Size', 'Name', 'Batch'] as const
type Tab = (typeof TABS)[number]
const TAB_OF: Record<keyof LineErrors, Tab> = { product: 'Colour', size: 'Size', name: 'Name', batch: 'Batch' }

/** "Classic MDI Navy Blue" -> "Classic MDI" (the colour is shown separately) */
export const lineName = (p: { name: string; colour: string }) => p.name.replace(p.colour, '').trim() || p.name

/**
 * The home screen after sign-in: the garment fills the screen and turns as you scroll, drag or
 * add it to the bag. Phones: one control at a time under tabs. Laptops: every control in a column.
 */
export default function Customiser({ form, draft, setDraft, onCheckout }: {
  form: OrderForm; draft: Draft; setDraft: Dispatch<SetStateAction<Draft>>; onCheckout(): void
}) {
  const round = form.round!
  const theme = useTheme()
  const toast = useToast()
  const cap = itemCap(round)
  const { bag, wip, editing } = draft
  const product = form.products.find((p) => p.id === wip.product_id)
  // hoodie rounds can sell more than one style (pullover, full zip, quarter-zip): pick the style first,
  // then only that style's colours are offered
  const styles = theme.garment === 'hoodie' ? stylesOn(form.products) : []
  const hasStyles = styles.length > 1
  const style: Style | null = theme.garment === 'hoodie' && product ? styleOf(product) : null
  const colourOptions = hasStyles && style ? form.products.filter((p) => styleOf(p) === style) : form.products
  const tabs = hasStyles ? TABS : TABS.filter((t) => t !== 'Style')
  const [tab, setTab] = useState<Tab>(hasStyles ? 'Style' : 'Colour')
  const [view, setView] = useState<ShirtView>('back')
  // where the batch prints: the polo's PG'26 is on the back, the hoodie's "Batch of 2028" on the front
  const batchSide: ShirtView = theme.garment === 'hoodie' ? 'front' : 'back'
  // the navy quarter-zip has a plain back: no name is taken for it
  const noNameSku = style === 'Quarter zip'
  // "No name" is switched on for the quarter-zip only while it is the quarter-zip: moving to another style
  // switches it off again (unless the student had switched it on themselves before)
  const forcedNoName = useRef(false)
  useEffect(() => {
    if (noNameSku && !wip.no_name) {
      forcedNoName.current = true
      setDraft((d) => ({ ...d, wip: { ...d.wip, no_name: true } }))
    } else if (!noNameSku && forcedNoName.current) {
      forcedNoName.current = false
      if (wip.no_name) setDraft((d) => ({ ...d, wip: { ...d.wip, no_name: false } }))
    }
  }, [noNameSku, wip.no_name, setDraft])
  const [shown, setShown] = useState(false)
  const [spin, setSpin] = useState(0)
  const [bump, setBump] = useState(0)
  const [sheet, setSheet] = useState<'bag' | 'size' | 'photo' | null>(null)
  const photo = useFileUrl('form-assets', product?.photo_paths[0])
  const nameIn = useRef<HTMLInputElement>(null)
  const ownIn = useRef<HTMLInputElement>(null)
  const errs = shown ? lineErrors(wip, form) : {}
  const ownBatch = isOwnBatch(round.print_batches, wip.batch) && wip.batch !== ''
  const full = !editing && bag.length >= cap

  if (!form.products.length) {
    return (
      <section className="empty">
        <h1>Nothing on sale yet.</h1>
        <p className="lede">MART hasn't put any items on this round. Check back soon or watch the MART group.</p>
      </section>
    )
  }

  const edit = (fn: (l: Line) => Line) => setDraft((d) => ({ ...d, wip: fn(d.wip) }))
  const choose = (id: string) => {
    const r = pickProduct(wip, form.products.find((x) => x.id === id)!)
    edit(() => r.line)
    if (r.note) toast(r.note)
  }
  // a new style keeps the colour when that style comes in it, else takes the style's first colour
  const chooseStyle = (s: Style) => {
    if (s === style) return
    const inStyle = form.products.filter((p) => styleOf(p) === s)
    const same = inStyle.find((p) => product && p.colour.trim().toLowerCase() === product.colour.trim().toLowerCase())
    const next = same ?? inStyle[0]
    if (next) choose(next.id)
    setView('front')
  }

  const commit = () => {
    if (full) return toast(`That's the most for one order (${cap}).`)
    const e = lineErrors(wip, form)
    const first = Object.keys(e)[0] as keyof LineErrors | undefined
    if (first) {
      setShown(true)
      setTab(TAB_OF[first])
      if (first === 'name') {
        setView('back')
        requestAnimationFrame(() => nameIn.current?.focus())
      }
      return toast(e[first]!)
    }
    setDraft((d) => {
      const nextBag = d.editing ? d.bag.map((l) => (l.key === d.editing ? d.wip : l)) : [...d.bag, d.wip]
      return { ...d, bag: nextBag, wip: newLine(form, d.wip), editing: null }
    })
    setShown(false)
    setSpin((n) => n + 1)
    setBump((n) => n + 1)
    setView('back')
    toast(editing ? 'Item updated.' : `In the bag. ${bag.length + 1} of ${cap}. Same size and name are ready for another.`)
  }

  const editItem = (key: string) => {
    const l = bag.find((x) => x.key === key)
    if (!l) return
    setDraft((d) => ({ ...d, wip: { ...l }, editing: key }))
    setSheet(null)
    setShown(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const remove = (key: string) => {
    setDraft((d) => ({
      ...d, bag: d.bag.filter((l) => l.key !== key),
      ...(d.editing === key ? { editing: null, wip: newLine(form, d.wip) } : {}),
    }))
    toast('Item removed.')
  }
  const cancelEdit = () => {
    setDraft((d) => ({ ...d, editing: null, wip: newLine(form, d.bag[d.bag.length - 1]) }))
    setShown(false)
  }

  const printName = wip.no_name ? '' : wip.name.trim()
  const sw = swatch(product?.colour ?? '')
  const total = linesTotal(form, bag)
  // what this item costs with the rest of the bag: MART members get the member price on only a few items
  const pct = round.discount_pct ?? 0
  // a special discount for this person: ₹ off per item (replaces the member price)
  const special = round.special_off_inr ?? 0
  const nDisc = round.discount_items ?? cap
  const listPrice = product ? (product.list_price_inr ?? product.price_inr) : 0
  const withWip = editing ? bag.map((l) => (l.key === editing ? wip : l)) : [...bag, wip]
  const at = editing ? bag.findIndex((l) => l.key === editing) : bag.length
  const wipPrice = product ? linePrices(form, withWip)[at] ?? listPrice : 0
  // % off this product for MART members: the round's percentage, or worked out from a member price set in Admin
  const off = product ? percentOff(listPrice, product.price_inr, pct) : 0
  const cta = editing ? 'Update item' : full ? `Bag full (${cap})` : 'Add to bag'
  // a tab turns the garment to the side it prints on
  const openTab = (t: Tab) => { setTab(t); if (t === 'Name') setView('back'); if (t === 'Batch') setView(batchSide) }
  // phones: a "next" button walks through the tabs (laptops show every option at once, so it is hidden there)
  const nextTab = (tabs as readonly Tab[])[(tabs as readonly Tab[]).indexOf(tab) + 1] as Tab | undefined

  return (
    <div className="cz" style={{ ['--shirt' as string]: sw.base }}>
      <div className="cz-stage">
        {theme.snow && <Snow />}
        <div className="cz-orbit" aria-hidden="true" />
        <div className="cz-orbit two" aria-hidden="true" />
        <p className="cz-word" aria-hidden="true">{theme.word}</p>
        <p className="cz-round">{round.title}{round.intro ? <><span aria-hidden="true"> ✦ </span>{round.intro}</> : null}</p>
        <span className="sparkle s1" aria-hidden="true" /><span className="sparkle s2" aria-hidden="true" /><span className="sparkle s3" aria-hidden="true" />
        <SpinGarment garment={theme.garment} colour={product?.colour ?? ''} zip={style === 'Zipper'} printName={printName} printBatch={wip.batch}
          view={view} onView={setView} spin={spin}
          label={`${product?.colour ?? ''} ${style === 'Zipper' ? 'zip ' : style === 'Quarter zip' ? 'quarter-zip ' : ''}${theme.noun}, ${view} view${printName ? `, ${printName} printed on the back` : ''}`} />
        {spin > 0 && <span className="burst" key={spin} aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}</span>}
        <div className="cz-views" role="group" aria-label="Side">
          {(['front', 'back'] as const).map((v) => (
            <button key={v} type="button" className="pill" aria-pressed={view === v} onClick={() => setView(v)}>{v === 'front' ? 'Front' : 'Back'}</button>
          ))}
        </div>
        <Countdown closesAt={round.closes_at} />
        {theme.samples && <p className="cz-samples">{theme.samples}</p>}
        <p className="cz-hint" aria-hidden="true">Drag to spin <span>↻</span></p>
        <button type="button" className="bag-btn" key={bump} onClick={() => setSheet('bag')} aria-label={`Bag, ${bag.length} ${bag.length === 1 ? 'item' : 'items'}`}>
          Bag <b>{bag.length}</b>
        </button>
      </div>

      <div className="cz-panel">
        <span className="cz-grip" aria-hidden="true" />
        {editing && (
          <p className="cz-editing">Editing item {bag.findIndex((l) => l.key === editing) + 1} <button type="button" className="link" onClick={cancelEdit}>Cancel</button></p>
        )}
        <div className="cz-tabs" role="tablist" aria-label="Customise">
          {tabs.map((t) => (
            <button key={t} type="button" role="tab" id={`tab-${t}`} aria-controls={`pane-${t}`} aria-selected={tab === t} className={errs[(Object.keys(TAB_OF) as (keyof LineErrors)[]).find((k) => TAB_OF[k] === t)!] ? 'bad' : ''}
              aria-invalid={errs[(Object.keys(TAB_OF) as (keyof LineErrors)[]).find((k) => TAB_OF[k] === t)!] ? true : undefined}
              onClick={() => openTab(t)}>{t}</button>
          ))}
        </div>

        {hasStyles && (
          <section className="cz-sec" id="pane-Style" role="tabpanel" aria-labelledby="tab-Style" data-on={tab === 'Style'}>
            <Choice legend={<span className="cz-h">Style</span>} variant="chips" options={styles} value={style ?? ''}
              onChange={chooseStyle} />
            {style && <p className="fineprint" style={{ margin: '12px 0 0' }}>{optionsNote(colourOptions.length)}: {colourOptions.map((p) => p.colour).join(', ')}.</p>}
            {(styles.includes('Zipper') || styles.includes('No zipper')) && (
              <p className="fineprint" style={{ margin: '6px 0 0' }}>Both the zipper and no-zipper hoodies have pockets on the sides.</p>
            )}
            {style === 'Quarter zip' && <p className="fineprint" style={{ margin: '6px 0 0' }}>The design is embroidered.</p>}
          </section>
        )}

        <section className="cz-sec" id="pane-Colour" role="tabpanel" aria-labelledby="tab-Colour" data-on={tab === 'Colour'}>
          <h2 className="cz-h">Colour{hasStyles && style ? <span className="cz-sub"> · {style}</span> : null}</h2>
          <Choice legend="Colour" hideLegend variant="swatches" options={colourOptions.map((p) => p.id)} value={product?.id ?? ''} error={errs.product}
            onChange={choose}
            render={(id) => {
              const p = form.products.find((x) => x.id === id)!
              return <><i className="swatch" style={{ background: swatch(p.colour).base }} /><span className="sr-only">{p.colour}, {inr(nDisc > 0 ? p.price_inr : (p.list_price_inr ?? p.price_inr))}</span></>
            }} />
          {hasStyles && <p className="fineprint cz-note">{optionsNote(colourOptions.length)}</p>}
          <p className="cz-cap">
            <b>{product?.colour}</b> · {product ? lineName(product) : ''} ·{' '}
            {product && wipPrice < listPrice ? (
              // on the round's discount list: the full price struck through, then what they pay
              <><s className="was">{inr(listPrice)}</s> <b>{inr(wipPrice)}</b> <span className="off">{off}% off</span></>
            ) : inr(listPrice)}
            {photo && <> · <button type="button" className="link" onClick={() => setSheet('photo')}>See photo</button></>}
          </p>
        </section>

        <section className="cz-sec" id="pane-Size" role="tabpanel" aria-labelledby="tab-Size" data-on={tab === 'Size'}>
          <Choice legend={<span className="cz-h">Size</span>} variant="sizes" options={product?.sizes ?? []} value={wip.custom ? '' : wip.size} error={wip.custom ? null : errs.size}
            onChange={(s) => edit((l) => ({ ...l, size: s, custom: false }))}
            aside={
              <span className="links">
                {product?.allow_custom_size && !wip.custom && <button type="button" className="link small" onClick={() => edit((l) => ({ ...l, custom: true }))}>Not listed?</button>}
                <button type="button" className="link small" onClick={() => setSheet('size')}>Size help</button>
              </span>
            } />
          {product?.allow_custom_size && wip.custom && (
            <Field label="Your size" error={errs.size ?? (wip.custom_size ? customSizeError(wip.custom_size) : null)} hint="e.g. Chest 38 / Length 28"
              aside={<button type="button" className="link small" onClick={() => edit((l) => ({ ...l, custom: false }))}>Use the list</button>}>
              {(a) => <input {...a} className="input" placeholder="Chest 38 / Length 28" value={wip.custom_size} maxLength={40} onChange={(e) => { const v = e.target.value; edit((l) => ({ ...l, custom_size: v })) }} />}
            </Field>
          )}
        </section>

        <section className="cz-sec" id="pane-Name" role="tabpanel" aria-labelledby="tab-Name" data-on={tab === 'Name'}>
          {noNameSku ? (
            <div className="no-name-box">
              <span className="cz-h">Name on the back</span>
              <p>No name for this product</p>
              <span className="fineprint">{wip.batch === NO_BATCH ? 'Nothing is printed on the back.' : 'Only the MDI logo and Established year on the right arm is printed.'}</span>
            </div>
          ) : (
          <Field label={<span className="cz-h">Name on the back</span>} error={errs.name}
            hint={wip.no_name ? (wip.batch === NO_BATCH ? 'No name and no batch: nothing printed for you.' : 'Only the batch will be printed.') : `Up to ${round.name_max} characters`}
            aside={
              <label className="switch">
                <input type="checkbox" checked={wip.no_name} onChange={(e) => { const on = e.target.checked; edit((l) => ({ ...l, no_name: on })); setView('back') }} />
                <span>No name</span>
              </label>
            }>
            {(a) => (
              <div className="print-wrap">
                <input {...a} ref={nameIn} className="input print" autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="done"
                  placeholder={wip.no_name ? 'NO NAME' : 'YOUR NAME'} value={wip.no_name ? '' : wip.name} disabled={wip.no_name}
                  onFocus={() => setView('back')}
                  onChange={(e) => { const v = cleanPrintName(e.target.value, round.name_max); edit((l) => ({ ...l, name: v })) }} />
                {!wip.no_name && <span className="counter" aria-hidden="true">{wip.name.length}/{round.name_max}</span>}
              </div>
            )}
          </Field>
          )}
        </section>

        <section className="cz-sec" id="pane-Batch" role="tabpanel" aria-labelledby="tab-Batch" data-on={tab === 'Batch'}>
          <Choice legend={<span className="cz-h">Batch on the {batchSide}</span>} variant="chips"
            options={[...round.print_batches, NO_BATCH, OTHER_BATCH]} value={ownBatch ? OTHER_BATCH : wip.batch}
            error={ownBatch ? null : errs.batch}
            onChange={(b) => {
              // Other: an alum's own batch, typed below (keeps one typed before)
              const next = b === OTHER_BATCH ? (ownBatch ? wip.batch : OWN_PREFIX) : b
              edit((l) => ({ ...l, batch: next })); setView(batchSide)
              if (b === OTHER_BATCH) requestAnimationFrame(() => ownIn.current?.focus())
            }} />
          {wip.batch === NO_BATCH && <p className="fineprint" style={{ margin: 0 }}>Nothing is printed where the batch goes.</p>}
          {ownBatch && (
            <Field label="Your batch" error={errs.batch} hint="Two digits, e.g. 15 for PG'15">
              {(a) => (
                <div className="print-wrap own-batch">
                  <span className="own-prefix" aria-hidden="true">{OWN_PREFIX}</span>
                  <input {...a} ref={ownIn} className="input print" inputMode="numeric" autoComplete="off" maxLength={2} placeholder="15"
                    aria-label="Your batch year, two digits after PG'"
                    value={wip.batch.slice(OWN_PREFIX.length)}
                    onFocus={() => setView(batchSide)}
                    onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 2); edit((l) => ({ ...l, batch: OWN_PREFIX + v })) }} />
                </div>
              )}
            </Field>
          )}
        </section>

        {(pct > 0 || special > 0) && product && off > 0 && (
          // listed emails: said right by the price they pay, on phones and laptops
          <p className="cz-deal">
            {nDisc === 0 ? <><b>{special > 0 ? 'Your special discount' : 'MART member discount'}</b> · already used on your earlier orders</> : <>
              <b>{special > 0 ? `${inr(special)} off for you` : `${off}% off for MART members`}</b> on {nDisc} {nDisc === 1 ? 'item' : 'items'}
              {wipPrice < listPrice ? <> · <s>{inr(listPrice)}</s> {inr(wipPrice)}</> : <> · already used</>}</>}
          </p>
        )}
        <div className={`cz-cta${nextTab ? ' has-next' : ''}`}>
          {nextTab && (
            <button type="button" className="btn cz-next" onClick={() => openTab(nextTab)} aria-controls={`pane-${nextTab}`}>
              {nextTab} <span aria-hidden="true">→</span>
            </button>
          )}
          <button type="button" className="btn primary go" onClick={commit} disabled={full}>
            <span>{cta}</span><b>{inr(wipPrice)}</b>
          </button>
          {bag.length > 0 && !editing && (
            <button type="button" className="btn ghost" onClick={onCheckout}>Checkout · {inr(total)}</button>
          )}
        </div>
        <p className="fineprint">Saved in this browser as you go.</p>
      </div>

      <Sheet open={sheet === 'bag'} onClose={() => setSheet(null)} title={`Your bag · ${bag.length} of ${cap}`}>
        {bag.length ? (
          <>
            <BagList form={form} lines={bag} onEdit={editItem} onRemove={remove} />
            <div className="bag-total"><span>Total</span><b>{inr(total)}</b></div>
            <button type="button" className="btn primary go" onClick={() => { setSheet(null); onCheckout() }}><span>Checkout</span><b>{inr(total)}</b></button>
            {!full && <button type="button" className="btn ghost wide" onClick={() => setSheet(null)}>Add another</button>}
          </>
        ) : (
          <p className="lede">Nothing in the bag yet. Make one, then tap <b>Add to bag</b>.</p>
        )}
      </Sheet>
      <Sheet open={sheet === 'size'} onClose={() => setSheet(null)} title="Size help">
        <p>{theme.sizeHelp}</p>
        <img className="sheet-photo" src={sizeChart} alt="Size chart: chest and length for each size" />
        {product?.allow_custom_size && <p>Need something else? Close this and tap <b>Not listed?</b> to type your measurements.</p>}
      </Sheet>
      <Sheet open={sheet === 'photo'} onClose={() => setSheet(null)} title={product?.name ?? 'Photo'}>
        {photo && <img className="sheet-photo" src={photo} alt={product?.name ?? ''} />}
        {product?.description && <p>{product.description}</p>}
      </Sheet>
    </div>
  )
}
