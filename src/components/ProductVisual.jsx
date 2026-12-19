// PanTrade B2B — product visual: real local photo if set, otherwise a crisp
// inline-SVG / gradient fallback. No external image URLs are ever used.
// COTPA gate: a locked tobacco SKU NEVER shows its real photo — only the
// frosted lock visual — until login unlocks it.
import { useState } from 'react'
import { Leaf, Package, Cigarette, Flame, ShoppingBag } from 'lucide-react'

const PALETTES = {
  CIGARETTES: ['#1f2937', '#4b5563'],
  PAAN_MASALA: ['#0b5c3f', '#2ea36f'],
  ZARDA: ['#7c2d12', '#b45309'],
  BETEL_RAW: ['#15803d', '#65a30d'],
  ACCESSORIES: ['#b45309', '#d97706'],
}

function CategoryIcon({ category, size = 40 }) {
  const props = { size, className: 'text-white/90' }
  if (category === 'BETEL_RAW') return <Leaf {...props} />
  if (category === 'ACCESSORIES') return <Flame {...props} />
  if (category === 'CIGARETTES') return <Cigarette {...props} />
  return <Package {...props} />
}

function SvgFallback({ sku, locked, size }) {
  const [c1, c2] = PALETTES[sku.category] || PALETTES.PAAN_MASALA
  const initial = sku.name.charAt(0)
  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
    >
      <span className="absolute -right-3 -top-4 select-none text-[92px] font-extrabold leading-none text-white/10">
        {initial}
      </span>
      <div className="relative flex flex-col items-center gap-1 text-white">
        <CategoryIcon category={sku.category} size={size === 'lg' ? 56 : 40} />
        <span className="max-w-[130px] text-center text-[11px] font-bold uppercase tracking-wider opacity-90">
          {sku.catLabel}
        </span>
      </div>
      {locked && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-900/60 backdrop-blur-[3px]">
          <ShoppingBag size={26} className="text-white" />
          <span className="text-[11px] font-bold text-white">Locked — Login karke Unlock karein</span>
        </div>
      )}
    </div>
  )
}

export default function ProductVisual({ sku, locked = false, size = 'md' }) {
  const [imgFailed, setImgFailed] = useState(false)

  // COTPA gate first: locked tobacco never reveals its real photo.
  if (locked) return <SvgFallback sku={sku} locked size={size} />

  if (sku.imageUrl && !imgFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white via-slate-50 to-slate-200 p-2 dark:from-white/95 dark:via-white/90 dark:to-slate-300">
        <img
          src={sku.imageUrl}
          alt={sku.name}
          loading="lazy"
          decoding="async"
          className="max-h-full max-w-full rounded-lg object-contain shadow-sm"
          onError={() => setImgFailed(true)}
        />
      </div>
    )
  }
  return <SvgFallback sku={sku} locked={false} size={size} />
}
