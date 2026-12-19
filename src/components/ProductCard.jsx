// PanTrade B2B — bento-style product card.
import { motion } from 'framer-motion'
import { Lock, Minus, Plus } from 'lucide-react'
import { useStore } from '../lib/store'
import { LOW_STOCK_THRESHOLD } from '../lib/seed'
import { inr, lineTotals } from '../lib/money'
import { t } from '../lib/i18n'
import ProductVisual from './ProductVisual'

export default function ProductCard({ sku, index = 0, onQuickView, onNeedAuth }) {
  const { session, cart, addToCart, decrementQty, setQty, lang } = useStore()
  const locked = sku.isTobacco && !session?.tobaccoEligible
  const qty = cart[sku.id] || 0

  const handleTap = () => {
    if (locked) {
      onNeedAuth?.()
      return
    }
    onQuickView?.(sku)
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.3), duration: 0.3 }}
      whileTap={{ scale: 0.98 }}
      onClick={handleTap}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          handleTap()
        }
      }}
      tabIndex={0}
      className="relative cursor-pointer overflow-hidden rounded-2xl border border-emerald-900/10 bg-white shadow-sm dark:border-white/10 dark:bg-[#14211a]"
    >
      <div className="relative h-28">
        <ProductVisual sku={sku} locked={locked} />
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white">
          {sku.catLabel}
        </span>
        {sku.stock <= LOW_STOCK_THRESHOLD && !locked && (
          <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            Low stock
          </span>
        )}
        {locked && (
          <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-white">
            <Lock size={11} /> Locked
          </span>
        )}
      </div>
      <div className="p-3">
        <h3 className="text-sm font-bold leading-tight text-slate-900 dark:text-white">
          {locked ? 'Tobacco SKU — Locked' : sku.name}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {sku.pack} · HSN {sku.hsn}
        </p>
        {locked ? (
          <p className="mt-2 text-xs font-semibold text-slate-500">
            Price dekhne ke liye login karein.
          </p>
        ) : (
          <>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-base font-extrabold text-emerald-800 dark:text-emerald-300">
                {inr(lineTotals(sku, 1).rate)}
              </span>
              <span className="text-xs text-slate-400 line-through">{inr(sku.rspMrp)}</span>
              <span className="text-[11px] font-semibold text-slate-500">/ {sku.packUnit}</span>
            </div>
            <p className="text-[11px] text-slate-500">
              {t(lang, 'netRate')}
            </p>
          </>
        )}
        <div className="mt-2.5" onClick={(e) => e.stopPropagation()}>
          {locked ? (
            <button
              onClick={onNeedAuth}
              className="w-full rounded-xl bg-slate-800 py-2 text-xs font-bold text-white"
            >
              Login karke Unlock karein
            </button>
          ) : qty === 0 ? (
            <button
              onClick={() => addToCart(sku.id)}
              className="w-full rounded-xl bg-emerald-700 py-2 text-xs font-bold text-white active:scale-95"
            >
              {t(lang, 'add')}
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-1 py-1 dark:bg-emerald-900/40">
              <button
                aria-label="Kam karein"
                onClick={() => decrementQty(sku.id)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-emerald-800 shadow-sm active:scale-90 dark:bg-slate-800 dark:text-white"
              >
                <Minus size={16} />
              </button>
              <span className="text-sm font-extrabold text-emerald-900 dark:text-white">
                {qty} {sku.packUnit}
              </span>
              <button
                aria-label="Badhaayein"
                onClick={() => setQty(sku.id, qty + sku.step)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-sm active:scale-90"
              >
                <Plus size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.article>
  )
}
