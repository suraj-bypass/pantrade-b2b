// PanTrade B2B — Framer Motion spring bottom-sheet Quick-View.
import { AnimatePresence, motion } from 'framer-motion'
import { Minus, Plus, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { inr, lineTotals } from '../lib/money'
import ProductVisual from './ProductVisual'

export default function QuickView({ sku, onClose }) {
  const { cart, addToCart, decrementQty, setQty, showToast } = useStore()
  const qty = sku ? cart[sku.id] || 0 : 0
  const t = sku ? lineTotals(sku, Math.max(qty, 1)) : null
  const bulkActive = sku ? Math.max(qty, 1) >= sku.bulkThreshold : false
  const savingPerUnit = sku ? sku.baseRate - sku.bulkRate : 0
  const progress = sku ? Math.min(100, (Math.max(qty, 1) / sku.bulkThreshold) * 100) : 0

  return (
    <AnimatePresence>
      {sku && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={sku.name}
            className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-[#14211a]"
            initial={{ y: '100%', opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-slate-300 sm:hidden" />
            <button
              onClick={onClose}
              aria-label="Band karein"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white"
            >
              <X size={18} />
            </button>
            <div className="relative h-44">
              <ProductVisual sku={sku} size="lg" />
            </div>
            <div className="p-4">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                  {sku.catLabel}
                </span>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  Stock: {sku.stock} {sku.packUnit} available
                </span>
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-slate-900 dark:text-white">{sku.name}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {sku.pack} · HSN {sku.hsn}
              </p>

              {/* Bulk Slab Savings Meter */}
              <div className="mt-4 rounded-2xl bg-amber-50 p-3 dark:bg-amber-900/20">
                <div className="flex justify-between text-xs font-bold text-amber-900 dark:text-amber-200">
                  <span>Bulk Slab Savings</span>
                  <span>
                    {bulkActive
                      ? `Bachat: ${inr(savingPerUnit)}/${sku.packUnit}`
                      : `${sku.bulkThreshold} ${sku.packUnit} par bulk rate`}
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-amber-200 dark:bg-amber-900">
                  <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                  {bulkActive
                    ? `Bulk rate ${inr(sku.bulkRate)}/${sku.packUnit} lagu — kul bachat ${inr(savingPerUnit * Math.max(qty, 1))}`
                    : `Abhi ${inr(sku.baseRate)}/${sku.packUnit} — ${sku.bulkThreshold - Math.max(qty, 1)} ${sku.packUnit} aur lein, ${inr(sku.bulkRate)} ka rate paayein.`}
                </p>
              </div>

              {/* Net rate — no tax breakup */}
              <div className="mt-3 rounded-2xl border border-slate-200 p-3 text-sm dark:border-white/10">
                <div className="flex justify-between"><span className="text-slate-500">Net Wholesale Rate / {sku.packUnit}</span><b>{inr(t.rate)}</b></div>
                <div className="mt-1 flex justify-between"><span className="text-slate-500">Qty</span><b>{Math.max(qty, 1)} {sku.packUnit}</b></div>
                <div className="mt-1 flex justify-between border-t border-slate-100 pt-1 dark:border-white/10"><span className="font-bold">Line total</span><b>{inr(t.total)}</b></div>
              </div>
            </div>

            {/* Sticky stepper footer */}
            <div className="sticky bottom-0 flex items-center gap-3 border-t border-slate-200 bg-white p-4 pb-24 dark:border-white/10 dark:bg-[#14211a]">
              {qty === 0 ? (
                <button
                  onClick={() => {
                    addToCart(sku.id)
                    showToast(`${sku.name} cart mein jud gaya.`)
                  }}
                  className="flex-1 rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white active:scale-95"
                >
                  + Add
                </button>
              ) : (
                <div className="flex flex-1 items-center justify-between rounded-xl bg-emerald-50 px-1 py-1 dark:bg-emerald-900/40">
                  <button aria-label="Kam karein" onClick={() => decrementQty(sku.id)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-emerald-800 shadow-sm active:scale-90 dark:bg-slate-800 dark:text-white">
                    <Minus size={18} />
                  </button>
                  <span className="text-base font-extrabold">{qty} {sku.packUnit}</span>
                  <button aria-label="Badhaayein" onClick={() => setQty(sku.id, qty + sku.step)} className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-sm active:scale-90">
                    <Plus size={18} />
                  </button>
                </div>
              )}
              <div className="text-right">
                <div className="text-[11px] text-slate-500">Line total</div>
                <div className="text-lg font-extrabold text-emerald-800 dark:text-emerald-300">{inr(t.total)}</div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
