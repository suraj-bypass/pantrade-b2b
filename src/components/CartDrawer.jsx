// PanTrade B2B — cart drawer + checkout (Cash / UPI on Delivery).
// Delivery Details (address + live GPS location) are collected before placing
// the order, validated (address required), and auto-saved for the next order.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Banknote, CheckCircle2, MapPin, Minus, Navigation, Plus, Smartphone, Trash2, Truck, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { DISTRIBUTOR_WHATSAPP } from '../lib/firebase'
import { FREE_DELIVERY_MOV, DELIVERY_FEE } from '../lib/seed'
import { buildOrderMessage, bulkNudge, inr, lineTotals } from '../lib/money'
import { t } from '../lib/i18n'
import ConfirmDialog from './ConfirmDialog'

const EMPTY_DELIVERY = { address: '', landmark: '', lat: null, lng: null, mapsUrl: '', altPhone: '', email: '', note: '' }

export default function CartDrawer({ open, onClose, onNeedAuth }) {
  const { session, products, cart, totals, deliveryFee, grandTotal, decrementQty, setQty, clearCart, placeOrder, showToast, delivery: savedDelivery, saveDelivery, lang } = useStore()
  const [payMode, setPayMode] = useState('Cash on Delivery')
  const [placing, setPlacing] = useState(false)
  const [placed, setPlaced] = useState(null)
  const [delivery, setDelivery] = useState(() => ({ ...EMPTY_DELIVERY, ...(savedDelivery || {}) }))
  const [addrError, setAddrError] = useState('')
  const [locating, setLocating] = useState(false)
  const [locError, setLocError] = useState('')
  const [locCaptured, setLocCaptured] = useState(!!savedDelivery?.mapsUrl)
  const [clearConfirm, setClearConfirm] = useState(false)
  const firstRender = useRef(true)

  // Prefill from saved delivery details when the drawer opens / they load.
  useEffect(() => {
    if (savedDelivery && (savedDelivery.address || savedDelivery.mapsUrl)) {
      setDelivery((d) => ({ ...EMPTY_DELIVERY, ...savedDelivery, address: d.address || savedDelivery.address }))
      setLocCaptured(!!savedDelivery.mapsUrl)
    }
  }, [open, savedDelivery?.mapsUrl]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save delivery details (debounced) so the next order is prefilled.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    if (!delivery.address.trim() && !delivery.mapsUrl) return undefined
    const t = setTimeout(() => { saveDelivery(delivery) }, 800)
    return () => clearTimeout(t)
  }, [delivery]) // eslint-disable-line react-hooks/exhaustive-deps

  const items = Object.entries(cart)
    .map(([id, qty]) => ({ sku: products.find((p) => p.id === id), qty }))
    .filter((x) => x.sku && x.qty > 0)

  const progress = Math.min(100, (totals.subtotal / FREE_DELIVERY_MOV) * 100)

  // Smart Cart Nudge: items near their bulk slab (rate savings only, no profit)
  const nudges = items
    .map(({ sku, qty }) => ({ sku, qty, nudge: bulkNudge(sku, qty) }))
    .filter((x) => x.nudge)

  const captureLocation = () => {
    if (!navigator.geolocation) {
      setLocError('Is browser mein GPS support nahi hai — address se kaam chalega.')
      return
    }
    setLocating(true)
    setLocError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6))
        const lng = Number(pos.coords.longitude.toFixed(6))
        const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`
        setDelivery((d) => ({ ...d, lat, lng, mapsUrl }))
        setLocCaptured(true)
        setLocating(false)
        saveDelivery({ ...delivery, lat, lng, mapsUrl })
        showToast('Location capture ho gayi.')
      },
      () => {
        setLocating(false)
        setLocError('Location nahi mili — browser location permission dein, ya sirf address se kaam chalega.')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  const doPlace = async () => {
    if (!session) {
      onNeedAuth?.()
      return
    }
    if (!delivery.address.trim()) {
      setAddrError('Full Shop Address bharna zaroori hai — bina address ke order place nahi hoga.')
      return
    }
    if (delivery.altPhone && !/^\d{10}$/.test(delivery.altPhone.trim())) {
      setAddrError('Alternate number 10-digit ka hona chahiye (ya khaali chhodein).')
      return
    }
    if (delivery.email && !/^\S+@\S+\.\S+$/.test(delivery.email.trim())) {
      setAddrError('Sahi Email ID daalein (ya khaali chhodein).')
      return
    }
    setAddrError('')
    setPlacing(true)
    try {
      const clean = await saveDelivery(delivery)
      const order = await placeOrder(payMode, clean)
      setPlaced(order)
      showToast(`Order ${order.id} place ho gaya!`)
    } finally {
      setPlacing(false)
    }
  }

  const waHref = placed
    ? `https://wa.me/${DISTRIBUTOR_WHATSAPP}?text=${encodeURIComponent(buildOrderMessage(placed, products))}`
    : '#'

  const inputCls = 'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white'

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-[#14211a]"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            <div className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-white/10">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {placed ? t(lang, 'orderPlacedTitle') : t(lang, 'myCart')}
              </h2>
              <button onClick={onClose} aria-label="Band karein" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white">
                <X size={18} />
              </button>
            </div>

            {placed ? (
              <div className="p-5 pb-24 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200">
                  <Truck size={28} />
                </div>
                <p className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white">Order {placed.id}</p>
                <p className="text-sm text-slate-500">Total Payable: <b className="text-emerald-700 dark:text-emerald-300">{inr(placed.grandTotal)}</b> · {placed.payMode}</p>
                <p className="mt-1 text-xs text-slate-400">Status /orders tab mein track karein.</p>
                {placed.delivery?.address && (
                  <p className="mt-2 rounded-xl bg-slate-50 p-3 text-left text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
                    <b>Delivery:</b> {placed.delivery.address}{placed.delivery.landmark ? `, ${placed.delivery.landmark}` : ''}
                    {placed.delivery.mapsUrl && (
                      <a href={placed.delivery.mapsUrl} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                        <MapPin size={13} /> Maps Mein Kholein
                      </a>
                    )}
                  </p>
                )}
                <a href={waHref} target="_blank" rel="noreferrer" className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#128c4a] py-3 text-sm font-bold text-white">
                  WhatsApp par PO Bhejein
                </a>
                <button onClick={() => { setPlaced(null); onClose() }} className="mt-2 w-full rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-700 dark:bg-white/10 dark:text-white">
                  Shopping Jaari Rakhein
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                <p className="text-base font-bold">Cart khaali hai</p>
                <p className="mt-1 text-sm">Catalog se product add karein.</p>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-4 pb-4 pt-4">
                  {/* Free delivery progress — threshold is on subtotal. */}
                  <div className="rounded-2xl bg-emerald-50 p-3 dark:bg-emerald-900/30">
                    <div className="flex justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      <span>{deliveryFee === 0 ? 'FREE delivery unlock ho gaya!' : `${inr(FREE_DELIVERY_MOV - totals.subtotal)} aur — FREE delivery`}</span>
                      <span>Subtotal {inr(totals.subtotal)} / {inr(FREE_DELIVERY_MOV)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-emerald-800 dark:text-emerald-200">FREE delivery ₹1,000+ subtotal par milti hai · Total Payable {inr(grandTotal)}</p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-emerald-200 dark:bg-emerald-900">
                      <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${progress}%` }} />
                    </div>
                  </div>

                  {/* Smart Cart Nudge — bulk slab ke paas wale items (sirf rate/bachat) */}
                  {nudges.map(({ sku, qty, nudge }) => (
                    <div key={sku.id} className="mt-3 flex items-center justify-between gap-2 rounded-2xl border-2 border-amber-500 bg-amber-50 p-3 dark:bg-amber-900/30">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-100">
                        Sirf {nudge.add} {sku.packUnit} aur jodein — bulk rate {inr(sku.bulkRate)}/{sku.packUnit} milega, {inr(nudge.saving)} ki bachat!
                        <span className="block text-[11px] font-semibold opacity-80">{sku.name} — bulk rate {inr(sku.bulkRate)}/{sku.packUnit} {sku.bulkThreshold} {sku.packUnit} par</span>
                      </p>
                      <button
                        onClick={() => { setQty(sku.id, qty + nudge.add); showToast(`${nudge.add} ${sku.packUnit} aur jud gaye — bulk rate lagu!`) }}
                        className="shrink-0 rounded-xl bg-amber-600 px-3 py-2 text-xs font-extrabold text-white active:scale-95"
                      >
                        Add {nudge.add}
                      </button>
                    </div>
                  ))}

                  <div className="mt-3 space-y-3">
                    {items.map(({ sku, qty }) => {
                      const t = lineTotals(sku, qty)
                      return (
                        <div key={sku.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3 dark:border-white/10">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{sku.name}</p>
                            <p className="text-xs text-slate-500">{inr(t.rate)} / {sku.packUnit} · Net Wholesale Rate</p>
                            <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{inr(t.total)}</p>
                          </div>
                          <div className="flex items-center gap-1 rounded-xl bg-emerald-50 px-1 py-1 dark:bg-emerald-900/40">
                            <button aria-label="Kam karein" onClick={() => decrementQty(sku.id)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-emerald-800 shadow-sm active:scale-90 dark:bg-slate-800 dark:text-white">
                              <Minus size={15} />
                            </button>
                            <span className="w-10 text-center text-sm font-extrabold">{qty}</span>
                            <button aria-label="Badhaayein" onClick={() => setQty(sku.id, qty + sku.step)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-sm active:scale-90">
                              <Plus size={15} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <button onClick={() => setClearConfirm(true)} className="mt-3 flex items-center gap-1 text-xs font-semibold text-red-600">
                    <Trash2 size={13} /> Cart khaali karein
                  </button>
                  <ConfirmDialog
                    open={clearConfirm}
                    title="Cart khaali karein?"
                    message={t(lang, 'clearCartConfirm')}
                    confirmLabel="Haan, khaali karein"
                    danger
                    onConfirm={() => { setClearConfirm(false); clearCart(); showToast('Cart khaali kar diya.') }}
                    onCancel={() => setClearConfirm(false)}
                  />

                  {/* Delivery Details — required before placing the order */}
                  <div className="mt-4 rounded-2xl border border-slate-200 p-3 dark:border-white/10">
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">Delivery Details</p>
                    <p className="text-[11px] text-slate-500">Ek baar bharne par agle order mein auto-fill ho jayega.</p>
                    <div className="mt-3 space-y-2">
                      <div>
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Full Shop Address *</label>
                        <textarea value={delivery.address} onChange={(e) => setDelivery((d) => ({ ...d, address: e.target.value }))} rows={2} placeholder="Dukaan ka pura address — gali, mohalla, area" className={`${inputCls} mt-1`} />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Landmark</label>
                        <input value={delivery.landmark} onChange={(e) => setDelivery((d) => ({ ...d, landmark: e.target.value }))} placeholder="Paas ki pehchan (e.g. Mandir ke paas)" className={`${inputCls} mt-1`} />
                      </div>
                      <button type="button" onClick={captureLocation} disabled={locating} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                        <Navigation size={16} /> {locating ? 'Location le rahe hain…' : 'Live Location Share Karein (GPS)'}
                      </button>
                      {locCaptured && delivery.mapsUrl && (
                        <p className="flex flex-wrap items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 size={14} /> ✓ Location Captured ({delivery.lat}, {delivery.lng})
                          <a href={delivery.mapsUrl} target="_blank" rel="noreferrer" className="underline">Maps par dekhein</a>
                        </p>
                      )}
                      {locError && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{locError}</p>}
                      <div>
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Alternate Mobile Number (Optional)</label>
                        <input value={delivery.altPhone} onChange={(e) => setDelivery((d) => ({ ...d, altPhone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} inputMode="numeric" placeholder="10-digit number" className={`${inputCls} mt-1`} />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Email ID (Optional — bill/updates ke liye)</label>
                        <input value={delivery.email} onChange={(e) => setDelivery((d) => ({ ...d, email: e.target.value }))} inputMode="email" placeholder="aap@email.com" className={`${inputCls} mt-1`} />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Delivery Note / Shop Timing (Optional)</label>
                        <input value={delivery.note} onChange={(e) => setDelivery((d) => ({ ...d, note: e.target.value }))} placeholder="e.g. Subah 10 baje ke baad" className={`${inputCls} mt-1`} />
                      </div>
                      {addrError && <p className="rounded-lg bg-red-50 p-2 text-xs font-bold text-red-600 dark:bg-red-900/30">{addrError}</p>}
                    </div>
                  </div>

                  {/* Payment selector */}
                  <div className="mt-4">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Payment (Delivery par)</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {[
                        { mode: 'Cash on Delivery', icon: Banknote },
                        { mode: 'UPI on Delivery', icon: Smartphone },
                      ].map(({ mode, icon: Icon }) => (
                        <button
                          key={mode}
                          onClick={() => setPayMode(mode)}
                          className={`flex items-center justify-center gap-2 rounded-xl border-2 py-3 text-sm font-bold ${payMode === mode ? 'border-emerald-700 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' : 'border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300'}`}
                        >
                          <Icon size={17} /> {mode === 'Cash on Delivery' ? 'Cash' : 'UPI'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 p-4 pb-24 dark:border-white/10">
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><b>{inr(totals.subtotal)}</b></div>
                    <div className="flex justify-between"><span className="text-slate-500">Delivery</span><b>{deliveryFee === 0 ? 'FREE' : inr(DELIVERY_FEE)}</b></div>
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-base dark:border-white/10"><span className="font-bold">{t(lang, 'totalPayable')}</span><b className="text-emerald-700 dark:text-emerald-300">{inr(grandTotal)}</b></div>
                  </div>
                  <button onClick={doPlace} disabled={placing} className="mt-3 w-full rounded-xl bg-emerald-700 py-3.5 text-sm font-bold text-white disabled:opacity-50">
                    {placing ? 'Place ho raha hai…' : `${t(lang, 'placeOrder')} — ${inr(grandTotal)}`}
                  </button>
                  {!session && <p className="mt-2 text-center text-xs text-slate-500">Order place karne ke liye login zaroori hai.</p>}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
