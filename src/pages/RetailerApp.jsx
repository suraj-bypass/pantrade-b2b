// PanTrade B2B — Retailer app (home): catalog, search, filters, Quick-View, cart.
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { LogOut, Search, ShoppingCart } from 'lucide-react'
import { useStore } from '../lib/store'
import { AuthButtons, LangToggle, TopTabBar, useLogoAdminTap } from '../App'
import { CATEGORIES } from '../lib/seed'
import { inr } from '../lib/money'
import { t } from '../lib/i18n'
import { DISTRIBUTOR_WHATSAPP } from '../lib/firebase'
import ProductCard from '../components/ProductCard'
// Code-splitting: modals load on demand only, so the main chunk stays < 500 KB.
const AuthModal = lazy(() => import('../components/AuthModal'))
const CartDrawer = lazy(() => import('../components/CartDrawer'))
const QuickView = lazy(() => import('../components/QuickView'))
const ConfirmDialog = lazy(() => import('../components/ConfirmDialog'))

// Category id -> i18n key, so the language toggle visibly translates the chips.
const CAT_KEY = {
  ALL: 'catAll',
  CIGARETTES: 'catCigarettes',
  PAAN_MASALA: 'catPaanMasala',
  ZARDA: 'catZarda',
  BETEL_RAW: 'catBetel',
  ACCESSORIES: 'catAccessories',
}

export default function RetailerApp() {
  const { products, session, cart, totals, logout, demoMode, showToast, lang, openAuth } = useStore()
  // NOTE: state must be declared BEFORE inquiryHref — it reads `query`.
  // (Phase 7 bug: inquiryHref was above useState, so `query` was in the
  // temporal dead zone and every first render threw
  // "ReferenceError: Cannot access 'query' before initialization",
  // leaving #root empty / white screen.)
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('ALL')
  const [quickView, setQuickView] = useState(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [logoutConfirm, setLogoutConfirm] = useState(false)
  const catalogRef = useRef(null)
  // Hidden owner shortcut: 5 taps on the logo/title opens /admin.
  const onLogoTap = useLogoAdminTap()
  // 1-tap unlisted product inquiry (WhatsApp, clean message — no profit figures)
  const inquiryHref = `https://wa.me/${DISTRIBUTOR_WHATSAPP}?text=${encodeURIComponent(
    `Namaste PanTrade B2B, mujhe ye product chahiye: ${query.trim() || '—'}. Kya aap iska rate aur stock bata sakte hain?`,
  )}`

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products.filter((p) => {
      if (cat !== 'ALL' && p.category !== cat) return false
      if (!q) return true
      return (p.name + ' ' + p.pack + ' ' + p.hsn + ' ' + p.catLabel).toLowerCase().includes(q)
    })
  }, [products, query, cat])

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-3 pb-36 sm:px-4">
      {/* Sticky white top header — pure white bg, light-grey bottom border */}
      <header className="sticky top-0 z-30 -mx-3 border-b border-[#e5e7eb] bg-white/95 px-3 py-3 backdrop-blur sm:-mx-4 sm:px-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            {/* onPointerDown (not onClick): touch taps can be swallowed by
                double-tap-zoom handling, which made the 5-tap shortcut fail. */}
            <h1 onPointerDown={onLogoTap} className="cursor-pointer select-none truncate text-lg font-extrabold leading-none text-[#0f172a] sm:text-xl">PanTrade <span className="text-emerald-700">B2B</span></h1>
            <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">{t(lang, 'subtitle')}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {demoMode && <span className="hidden min-[420px]:inline-flex rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">DEMO MODE</span>}
            {/* Logged-out: Login/Sign Up + lang toggle yahin header mein — scrollable tab row se bahar, 390px par hamesha visible. Logged-in: shop name + Logout + lang toggle. */}
            <AuthButtons />
            {session && (
              <button onClick={() => setLogoutConfirm(true)} className="flex max-w-[8rem] items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 sm:max-w-[12rem] sm:px-3 sm:py-2 sm:text-xs" title={session.shopName}>
                <LogOut size={14} className="shrink-0 text-emerald-700" />
                {/* Full shop name (was truncated to 12 chars) — wraps to 2 lines. */}
                <span className="break-words text-left leading-tight line-clamp-2">{session.shopName || t(lang, 'logout')}</span>
              </button>
            )}
            <LangToggle />
          </div>
        </div>
        {/* Light pill category chips — swipeable, active = solid green */}
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {CATEGORIES.map((c) => (
            <button key={c.id} onClick={() => setCat(c.id)} className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold ${cat === c.id ? 'bg-emerald-700 text-white shadow' : 'border border-slate-200 bg-white text-slate-600'}`}>
              {t(lang, CAT_KEY[c.id] || 'catalog')}
            </button>
          ))}
        </div>
        {/* Sticky tab bar directly under the header (header itself is sticky) */}
        <div className="mt-3">
          <TopTabBar />
        </div>
      </header>

      {/* Bright hero — white card on soft light-grey page, dark-slate type.
          Search lives here (prominent, rounded-full) instead of the sticky
          header, so the sticky bar stays slim on mobile. */}
      <section className="mt-4 rounded-3xl border border-[#e5e7eb] bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-xl font-extrabold leading-snug text-[#0f172a] sm:text-2xl">{t(lang, 'heroTitle')}</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">{t(lang, 'heroLine')}</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'searchPh')}
              className="w-full rounded-full border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm font-medium text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>
          <button
            onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="shrink-0 rounded-full bg-emerald-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm active:scale-95"
          >
            {t(lang, 'ctaCatalogue')}
          </button>
        </div>
      </section>

      {/* Catalog grid */}
      <main ref={catalogRef} className="mt-4 scroll-mt-36">
        <p className="mb-2 text-xs font-bold text-slate-500">{t(lang, 'productsCount', { n: filtered.length })}</p>
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 text-center shadow-sm">
            <p className="text-sm text-slate-500">{t(lang, 'noProduct')}</p>
            <a href={inquiryHref} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">
              {t(lang, 'newItem')} — WhatsApp
            </a>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((sku, i) => (
              <ProductCard key={sku.id} sku={sku} index={i} onQuickView={setQuickView} onNeedAuth={() => openAuth('login')} />
            ))}
          </div>
        )}
        {/* Bottom of catalog: ask for an unlisted item anytime */}
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-4 text-center shadow-sm">
          <p className="text-sm font-bold text-slate-700">Jo product list mein nahi hai, woh bhi mangwa sakte hain.</p>
          <a href={inquiryHref} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">
            {t(lang, 'newItem')} — WhatsApp
          </a>
        </div>
      </main>

      {/* Bottom cart bar */}
      <AnimatePresence>
        {totals.count > 0 && (
          <motion.button
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={() => setCartOpen(true)}
            className="fixed bottom-20 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between rounded-2xl bg-emerald-800 px-4 py-3.5 text-white shadow-xl"
          >
            <span className="flex flex-col items-start gap-0.5 text-sm font-bold">
              <span className="flex items-center gap-2"><ShoppingCart size={18} /> {totals.count} items · {inr(totals.total)}</span>
            </span>
            <span className="text-sm font-extrabold">{t(lang, 'viewCart')}</span>
          </motion.button>
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        <QuickView sku={quickView} onClose={() => setQuickView(null)} />
        <AuthModal />
        <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} onNeedAuth={() => { setCartOpen(false); openAuth('login') }} />
      </Suspense>
      {/* Logout needs a confirm — an instant logout on a header tap is too easy to hit by accident. */}
      <Suspense fallback={null}>
      <ConfirmDialog
        open={logoutConfirm}
        title={t(lang, 'logout')}
        message={t(lang, 'logoutConfirm')}
        confirmLabel={t(lang, 'logout')}
        danger
        onConfirm={() => { setLogoutConfirm(false); logout(); showToast('Logout ho gaya.') }}
        onCancel={() => setLogoutConfirm(false)}
      />
      </Suspense>
    </div>
  )
}
