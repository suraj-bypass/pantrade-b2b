// PanTrade B2B — app shell: routes + sticky top tab bar + toast + PWA install prompt.
// NOTE: the old fixed bottom nav was removed — it overlapped the Netlify badge.
// Tabs now live in a sticky bar directly under each page's top header (TopTabBar,
// rendered by the pages), and every page ends with pb-24 so the badge never
// covers a button or card.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Download, LogIn, ReceiptText, Store, UserPlus } from 'lucide-react'
import { StoreProvider, useStore } from './lib/store'
import { t } from './lib/i18n'
import RetailerApp from './pages/RetailerApp'
// Code-splitting: /orders and /admin load on demand only, so the first
// (retailer) load never downloads their code. RetailerApp stays eager.
const OrdersPage = lazy(() => import('./pages/OrdersPage'))
const AdminPanel = lazy(() => import('./pages/AdminPanel'))

function RouteLoading() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4">
      <p className="text-sm font-bold text-slate-500">Load ho raha hai…</p>
    </div>
  )
}

// Hidden owner shortcut: 5 taps on the "PanTrade B2B" logo/title within
// 4 seconds opens /admin. Retailers never see an Admin tab — only Catalog
// and Orders & Khata. /admin still opens by direct URL too.
// The handler is meant for onPointerDown (not onClick): on touch screens a
// tap can be swallowed by double-tap-zoom handling, which made 5 taps do
// nothing. On trigger a subtle toast confirms it opened.
export function useLogoAdminTap() {
  const navigate = useNavigate()
  const { showToast } = useStore()
  const tapsRef = useRef([])
  return () => {
    const now = Date.now()
    tapsRef.current = [...tapsRef.current.filter((t) => now - t < 4000), now]
    if (tapsRef.current.length >= 5) {
      tapsRef.current = []
      showToast('Admin khul raha hai…')
      navigate('/admin')
    }
  }
}

export function TopTabBar() {
  const { lang } = useStore()
  const link = ({ isActive }) =>
    `flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold ${isActive ? 'bg-emerald-700 text-white shadow' : 'bg-white text-slate-600 dark:bg-[#14211a] dark:text-slate-300'}`
  return (
    <nav aria-label="Main tabs" className="no-scrollbar flex items-center gap-2 overflow-x-auto">
      <NavLink to="/" end className={link}><Store size={15} /> {t(lang, 'catalog')}</NavLink>
      <NavLink to="/orders" className={link}><ReceiptText size={15} /> {t(lang, 'ordersKhata')}</NavLink>
    </nav>
  )
}

// Language toggle — always visible in the main header (never inside the
// scrollable tab row, where it scrolled off-screen on narrow phones).
export function LangToggle() {
  const { lang, setLang, showToast } = useStore()
  return (
    <button
      onClick={() => {
        const next = lang === 'dev' ? 'hi' : 'dev'
        setLang(next)
        // Unmistakable feedback — the toggle must visibly do something.
        showToast(next === 'dev' ? 'Hindi mein badal gaya' : 'Hinglish mein badal gaya')
      }}
      aria-label="Language badlein — Hinglish / Hindi"
      title="Language: Hinglish / हिंदी"
      className="flex shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-extrabold text-slate-700 sm:px-2.5 sm:py-2 sm:text-xs dark:border-white/20 dark:bg-[#14211a] dark:text-white"
    >
      <span className={lang === 'hi' ? 'text-emerald-700 dark:text-emerald-300' : 'opacity-50'}>A</span>
      <span className="opacity-40">/</span>
      <span className={lang === 'dev' ? 'text-emerald-700 dark:text-emerald-300' : 'opacity-50'}>अ</span>
    </button>
  )
}

// Logged-out: compact Login (ghost) + Sign Up (solid). Always visible in
// the main header — never inside the scrollable tab row. Logged-in: renders
// nothing (shop name + Logout live in the RetailerApp header).
export function AuthButtons() {
  const { lang, session, openAuth } = useStore()
  if (session) return null
  return (
    <>
      <button onClick={() => openAuth('login')} className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 sm:px-2.5 sm:py-2 sm:text-xs dark:border-white/20 dark:bg-[#14211a] dark:text-white">
        <LogIn size={13} /> {t(lang, 'login')}
      </button>
      <button onClick={() => openAuth('signup')} className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white sm:px-2.5 sm:py-2 sm:text-xs">
        <UserPlus size={13} /> {t(lang, 'signup')}
      </button>
    </>
  )
}

function Toast() {
  const { toast } = useStore()
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
          className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-xl"
        >
          {toast}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function InstallBanner() {
  const [deferred, setDeferred] = useState(null)
  const [dismissed, setDismissed] = useState(false)
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setDeferred(e) }
    const onInstalled = () => setDeferred(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  // Already installed as a PWA — nothing to offer.
  if (!deferred || dismissed || window.matchMedia('(display-mode: standalone)').matches) return null
  return (
    <div className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-2xl bg-emerald-800 p-3 text-white shadow-xl">
        <img src="/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold">PanTrade B2B — App Install Karein</p>
          <p className="text-xs opacity-80">Home screen par add karein, asli app ki tarah chalega.</p>
        </div>
        <button
          onClick={async () => { deferred.prompt(); await deferred.userChoice.catch(() => {}); setDeferred(null) }}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-extrabold text-emerald-800"
        >
          <Download size={14} /> Install
        </button>
        <button onClick={() => setDismissed(true)} aria-label="Band karein" className="shrink-0 text-lg leading-none opacity-70">×</button>
      </motion.div>
    </div>
  )
}

function Shell() {
  useEffect(() => {
    // PWA: register the service worker (production only)
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
  }, [])
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route path="/" element={<RetailerApp />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/admin" element={<AdminPanel />} />
          <Route path="*" element={<RetailerApp />} />
        </Routes>
      </Suspense>
      <InstallBanner />
      <Toast />
    </BrowserRouter>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}
