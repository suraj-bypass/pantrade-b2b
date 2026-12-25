// PanTrade B2B — app store (React context).
// Demo Mode: everything lives in localStorage under `pantrade_react_v2`.
// Firebase Mode: products / orders / retailers sync with Firestore in real time.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { DEMO_MODE, ADMIN_USERNAME, ADMIN_PASSWORD_SHA256, isFirebaseReady, loadFirebase } from './firebase'
import { LANG_KEY } from './i18n'
import { SEED_PRODUCTS, SEED_RETAILERS, ADMIN_ACTION_TO_STATUS } from './seed'
import { findRetailer, hashPassword, isValidEmail, isValidPhone, normalizePhone } from './passwords'
import { cartTotals, lineTotals } from './money'

const LS_KEY = 'pantrade_react_v2'
const DEMO_OTP = '123456'
// Admin unlock is session-scoped: the flag lives in sessionStorage, so a
// fresh tab must log in again (localStorage would persist it).
const ADMIN_SESSION_KEY = 'pantrade_admin_unlocked'

const StoreCtx = createContext(null)
export const useStore = () => useContext(StoreCtx)

// --- local persistence helpers (safe JSON, never crashes boot) ---
function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return null
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object') return null
    return d
  } catch {
    return null
  }
}

// --- purchaseCost secrecy ---
// purchaseCost NEVER rides on a product object in state: it lives only in
// the admin-only `costs` map (skuId -> cost). In Demo Mode the map is seeded
// from the local seed catalogue and saved to localStorage. In Live Mode the
// map is loaded from the admin-only Firestore collection `admin_costs/{skuId}`
// (rules: admin-only) and product docs in `products` never contain the field.
function stripCost(product) {
  if (!product || typeof product !== 'object') return product
  const { purchaseCost, ...rest } = product
  return rest
}
function costsFromProducts(list) {
  const costs = {}
  ;(list || []).forEach((p) => {
    if (typeof p?.purchaseCost === 'number' && p.purchaseCost > 0) costs[p.id] = p.purchaseCost
  })
  return costs
}

// Merge a Firestore snapshot into local state instead of replacing it.
// A plain replace wiped local-only rows on every snapshot — in fallback
// OTP mode (no Firebase sign-in) retailer orders live only on the phone,
// so a reload made /orders go empty, and Admin rate edits made in
// fallback mode were lost on reload too. Merge rules, by collection:
// - products: the NEWER row wins (Admin edits stamp updatedAt, a re-seed
//   bumps createdAt; rows without timestamps lose to Firestore). Local-only
//   rows are kept, and an empty Firestore collection (not seeded yet) never
//   blanks the catalog.
// - orders / retailers: FIRESTORE wins on shared ids (Admin status changes
//   and block/unblock must propagate), local-only rows are kept.
function mergeRows(localRows, remoteRows, field) {
  const local = Array.isArray(localRows) ? localRows : []
  const remote = Array.isArray(remoteRows) ? remoteRows : []
  if (field === 'products') {
    if (!remote.length) return local
    // Shared ids: the newer row wins — Admin edits stamp updatedAt, and a
    // re-seed bumps createdAt, so both propagate. Rows without any
    // timestamp (old local saves) lose to Firestore rows.
    const stamp = (r) => Math.max(r?.updatedAt || 0, r?.createdAt || 0)
    const byId = new Map()
    local.forEach((r) => { if (r?.id) byId.set(r.id, r) })
    remote.forEach((r) => {
      if (!r?.id) return
      const cur = byId.get(r.id)
      if (!cur || stamp(r) >= stamp(cur)) byId.set(r.id, r)
    })
    return [...byId.values()]
  }
  const byId = new Map()
  local.forEach((r) => { if (r?.id) byId.set(r.id, r) })
  remote.forEach((r) => { if (r?.id) byId.set(r.id, r) })
  const merged = [...byId.values()]
  if (field === 'orders') merged.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  return merged
}

// --- localStorage backfill ---
// Phones that already saved `pantrade_react_v2` hold cached products with
// empty imageUrl (and possibly other fields missing after a seed update).
// Merge every saved product with the current seed: seed fills in anything
// missing (imageUrl, new fields, new SKUs), but a saved value the owner or
// Admin changed (rates, stock, name) always wins — nothing is wiped and
// cart / session / orders / delivery / costs are untouched.
// --- login-to-unlock ---
// There is no manual approval gate any more: any logged-in retailer
// (18+ declaration done at login) is auto-unlocked for tobacco, unless
// the owner blocked them. Old saved records may still carry a locked
// flag — normalise on load so no logged-in retailer stays locked by
// stale data.
function normalizeRetailer(r) {
  if (!r || typeof r !== 'object') return r
  const { kycStatus: _kyc, password: _pw, ...rest } = r
  const blocked = rest.blocked === true
  return { ...rest, blocked, tobaccoEligible: !blocked }
}

function mergeWithSeed(savedProducts) {
  const seedById = new Map(SEED_PRODUCTS.map((p) => [p.id, stripCost(p)]))
  const merged = []
  const seen = new Set()
  ;(savedProducts || []).forEach((saved) => {
    if (!saved || typeof saved !== 'object' || !saved.id) return
    seen.add(saved.id)
    const seed = seedById.get(saved.id)
    // MOQ removed: every SKU is moq 1 / step 1 — old cached products are
    // force-updated so an old MOQ never sticks on a phone.
    merged.push(seed ? { ...seed, ...saved, moq: 1, step: 1, imageUrl: saved.imageUrl || seed.imageUrl || '' } : { ...stripCost(saved), moq: 1, step: 1 })
  })
  SEED_PRODUCTS.forEach((p) => {
    if (!seen.has(p.id)) merged.push(stripCost(p))
  })
  return merged
}

function defaultState() {
  return {
    products: SEED_PRODUCTS.map(stripCost),
    // Admin-only purchase costs (Demo Mode: seeded from the local catalogue).
    costs: costsFromProducts(SEED_PRODUCTS),
    orders: [],
    retailers: SEED_RETAILERS,
    // Per-retailer carts: each phone number keeps its own cart, so a new
    // retailer logging in never inherits the previous account's cart.
    // Keyed by phone; 'guest' is used while logged out.
    carts: {},
    cart: {},
    session: null, // { phone, shopName, tradeId, tobaccoEligible, blocked, isAdmin }
    lastOrder: null,
    // Saved delivery details — prefilled on the next order, never asked twice.
    delivery: { address: '', landmark: '', lat: null, lng: null, mapsUrl: '', altPhone: '', email: '', note: '' },
  }
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(() => {
    const saved = loadLocal()
    const base = defaultState()
    if (!saved) return base
    const savedProducts = Array.isArray(saved.products) && saved.products.length ? saved.products : base.products
    // Owner-costs self-heal (bug fix): a save whose costs map was empty
    // could never recover, because costsFromProducts(savedProducts) returns
    // {} once products are stripped of purchaseCost — so Owner Net Profit
    // showed purchase cost Rs.0 forever. In Demo Mode the seed costs are
    // therefore the base and saved costs override them; in Live Mode the
    // real admin_costs collection is the source of truth, so no seed
    // fallback is applied there.
    const seedCosts = costsFromProducts(SEED_PRODUCTS)
    const savedCosts = saved.costs && typeof saved.costs === 'object' ? saved.costs : {}
    const costs = DEMO_MODE
      ? { ...seedCosts, ...costsFromProducts(savedProducts), ...savedCosts }
      : { ...costsFromProducts(savedProducts), ...savedCosts }
    // Per-retailer carts: restore THIS phone's cart only — never another
    // account's. Legacy saves without a carts map fall back to the single
    // saved cart, which belonged to the saved session.
    const savedCarts = saved.carts && typeof saved.carts === 'object' ? saved.carts : {}
    const session0 = saved.session ? normalizeRetailer(saved.session) : null
    // Admin unlock is session-scoped: a fresh tab must log in again,
    // even though the retailer session itself persists.
    let adminUnlocked = false
    try { adminUnlocked = sessionStorage.getItem(ADMIN_SESSION_KEY) === '1' } catch { /* ignore */ }
    if (session0) session0.isAdmin = adminUnlocked && !!session0.isAdmin
    const cartKey = session0?.phone || 'guest'
    const cart = savedCarts[cartKey] !== undefined
      ? savedCarts[cartKey]
      : (saved.cart && typeof saved.cart === 'object' ? saved.cart : {})
    return {
      ...base,
      // Strip any purchaseCost that rode on old saved products (pre-v6 saves)
      // into the admin-only costs map, so no product object ever carries it.
      // mergeWithSeed backfills missing imageUrl / fields from the seed.
      products: mergeWithSeed(savedProducts),
      costs,
      carts: savedCarts,
      orders: Array.isArray(saved.orders) ? saved.orders : [],
      retailers: (Array.isArray(saved.retailers) && saved.retailers.length ? saved.retailers : base.retailers)
        .filter((r) => r?.id !== 'RET-DEMO-01' && r?.id !== 'RET-DEMO-02')
        .map(normalizeRetailer),
      cart,
      session: session0,
      lastOrder: saved.lastOrder || null,
      delivery: saved.delivery && typeof saved.delivery === 'object'
        ? { ...base.delivery, ...saved.delivery }
        : base.delivery,
    }
  })
  const [toast, setToast] = useState('')
  // Auth modal state (store-driven so TopTabBar on any page can open it)
  const [authModal, setAuthModal] = useState({ open: false, tab: 'login' })
  const openAuth = useCallback((tab) => setAuthModal({ open: true, tab: tab === 'signup' ? 'signup' : 'login' }), [])
  const closeAuth = useCallback(() => setAuthModal((m) => ({ ...m, open: false })), [])
  const [fbLive, setFbLive] = useState(false)
  // Language toggle (Hinglish <-> Devanagari), persisted.
  const [lang, setLangState] = useState(() => {
    try { return localStorage.getItem(LANG_KEY) === 'dev' ? 'dev' : 'hi' } catch { return 'hi' }
  })
  const setLang = useCallback((l) => {
    const next = l === 'dev' ? 'dev' : 'hi'
    setLangState(next)
    try { localStorage.setItem(LANG_KEY, next) } catch { /* ignore */ }
  }, [])
  const toastTimer = useRef(null)

  const showToast = useCallback((msg) => {
    setToast(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3200)
  }, [])

  // Write one SKU's purchase cost to the admin-only store: local `costs`
  // map always, plus Firestore `admin_costs/{skuId}` in Live Mode. The
  // public `products` collection is never given this value.
  const writeAdminCost = useCallback(async (skuId, cost) => {
    const value = typeof cost === 'number' && cost > 0 ? cost : 0
    setState((s) => {
      const next = { ...s.costs }
      if (value > 0) next[skuId] = value
      else delete next[skuId]
      return { ...s, costs: next }
    })
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, setDoc, deleteDoc } = await import('firebase/firestore')
        if (value > 0) await setDoc(doc(db, 'admin_costs', skuId), { purchaseCost: value, updatedAt: Date.now() })
        else await deleteDoc(doc(db, 'admin_costs', skuId))
      } catch { /* local costs map already updated */ }
    }
  }, [])

  // Persist locally on every change (demo mode source of truth; also a cache in Firebase mode)
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state))
    } catch { /* storage full / private mode — app keeps working in memory */ }
  }, [state])

  // Firebase real-time sync (only when configured). Firebase is loaded
  // lazily here — Demo Mode never downloads the SDK at all.
  useEffect(() => {
    if (!isFirebaseReady()) return undefined
    let unsubs = []
    let cancelled = false
    ;(async () => {
      try {
        const { db } = await loadFirebase()
        if (cancelled) return
        const { collection, onSnapshot, query, orderBy } = await import('firebase/firestore')
        const attach = (col, field) => {
          try {
            const q = query(collection(db, col), orderBy('createdAt', 'desc'))
            return onSnapshot(q, (snap) => {
              // Defence in depth: strip purchaseCost from any product doc
              // even if one was written before the admin_costs split.
              const rows = snap.docs.map((d) => {
                const data = d.data()
                return field === 'products' ? { id: d.id, ...stripCost(data) } : { id: d.id, ...data }
              })
              setState((s) => ({ ...s, [field]: mergeRows(s[field], rows, field) }))
              setFbLive(true)
            }, () => setFbLive(false))
          } catch {
            return () => {}
          }
        }
        unsubs = [attach('products', 'products'), attach('orders', 'orders'), attach('retailers', 'retailers')]
      } catch { /* stays in local/demo state */ }
    })()
    return () => { cancelled = true; unsubs.forEach((u) => u && u()) }
  }, [])

  // Admin-only purchase costs (Live Mode): read from `admin_costs/{skuId}`
  // ONLY while the signed-in session is an admin. Retailers never subscribe
  // to this collection, and the rules deny them even if they try directly.
  // In Demo Mode this effect does nothing — costs come from the seed/localStorage.
  // Fallback-OTP caveat: that login has no Firebase sign-in, so the
  // admin_costs read is denied (permission-denied) — in that case the seed
  // costs are used instead, so Owner Net Profit still works for the admin
  // on this device. (Admin-only: this branch runs only while isAdmin.)
  const isAdminSession = !!state.session?.isAdmin
  useEffect(() => {
    if (!isFirebaseReady() || !isAdminSession) {
      // Live Mode, non-admin: never hold owner costs in memory.
      if (isFirebaseReady()) setState((s) => ({ ...s, costs: {} }))
      return undefined
    }
    let unsub = null
    let cancelled = false
    const seedFallback = () => {
      if (!cancelled) setState((s) => ({ ...s, costs: costsFromProducts(SEED_PRODUCTS) }))
    }
    ;(async () => {
      try {
        const { db } = await loadFirebase()
        if (cancelled) return
        const { collection, onSnapshot } = await import('firebase/firestore')
        unsub = onSnapshot(collection(db, 'admin_costs'), (snap) => {
          const costs = {}
          snap.docs.forEach((d) => {
            const v = d.data()?.purchaseCost
            if (typeof v === 'number' && v > 0) costs[d.id] = v
          })
          setState((s) => ({ ...s, costs }))
        }, () => seedFallback())
      } catch { seedFallback() }
    })()
    return () => { cancelled = true; if (unsub) unsub() }
  }, [isAdminSession])

  // --- derived ---
  const products = state.products
  const orders = state.orders
  const session = state.session
  const cart = state.cart
  const totals = useMemo(() => cartTotals(products, cart), [products, cart])
  // No delivery fee, no minimum order: delivery hamesha 0, Total Payable
  // sirf products ka yog. (deliveryFee field sirf purane orders ke saath
  // compat ke liye 0 ke roop mein rakha hai.)
  const deliveryFee = 0
  const grandTotal = totals.total

  // --- cart ---
  // Every cart change also writes the cart into the per-phone `carts` map,
  // so each retailer keeps their own cart across logins (bug fix: a shared
  // single cart leaked the previous account's items to the next login).
  const withCart = (s, next) => ({
    ...s,
    cart: next,
    carts: { ...s.carts, [(s.session?.phone || 'guest')]: next },
  })

  const setQty = useCallback((skuId, qty) => {
    setState((s) => {
      const sku = s.products.find((p) => p.id === skuId)
      if (!sku) return s
      const next = { ...s.cart }
      if (qty <= 0) delete next[skuId]
      else next[skuId] = Math.max(sku.moq, Math.min(sku.stock, qty))
      return withCart(s, next)
    })
  }, [])

  const addToCart = useCallback((skuId) => {
    setState((s) => {
      const sku = s.products.find((p) => p.id === skuId)
      if (!sku) return s
      const cur = s.cart[skuId] || 0
      return withCart(s, { ...s.cart, [skuId]: cur === 0 ? sku.moq : cur + sku.step })
    })
  }, [])

  // EXACT minus logic (spec): cur <= moq ? 0 : cur - step
  const decrementQty = useCallback((skuId) => {
    setState((s) => {
      const sku = s.products.find((p) => p.id === skuId)
      if (!sku) return s
      const cur = s.cart[skuId] || 0
      const nextQty = cur <= sku.moq ? 0 : cur - sku.step
      const next = { ...s.cart }
      if (nextQty <= 0) delete next[skuId]
      else next[skuId] = nextQty
      return withCart(s, next)
    })
  }, [])

  const clearCart = useCallback(() => setState((s) => withCart(s, {})), [])

  // --- delivery details: auto-saved locally + to the retailer profile ---
  const saveDelivery = useCallback(async (details) => {
    const clean = {
      address: String(details?.address || '').trim(),
      landmark: String(details?.landmark || '').trim(),
      lat: details?.lat ?? null,
      lng: details?.lng ?? null,
      mapsUrl: String(details?.mapsUrl || ''),
      altPhone: String(details?.altPhone || '').replace(/\D/g, '').slice(0, 10),
      email: String(details?.email || '').trim(),
      note: String(details?.note || '').trim(),
    }
    setState((s) => ({
      ...s,
      delivery: clean,
      session: s.session ? { ...s.session, delivery: clean } : s.session,
      retailers: s.retailers.map((r) =>
        (s.session && (r.id === s.session.id || r.phone === s.session.phone)) ? { ...r, delivery: clean } : r,
      ),
    }))
    // Firestore retailer profile (Live Mode only; Demo Mode is localStorage)
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, updateDoc } = await import('firebase/firestore')
        const me = state.session
        if (me?.id) await updateDoc(doc(db, 'retailers', me.id), { delivery: clean })
      } catch { /* local state already saved */ }
    }
    return clean
  }, [state.session])

  // --- auth ---
  // Live Mode: real Firebase SMS OTP. If Firebase refuses to send SMS
  // (billing-not-enabled on the free Spark plan, operation-not-allowed,
  // quota exhausted, too many requests, captcha/network failure), fall
  // back to the demo OTP 123456 so retailers can still log in — catalog /
  // orders stay on Firestore (Live Mode). The fallback is surfaced to the
  // user in AuthModal (res.fallback).
  // The invisible reCAPTCHA verifier is created ONCE and reused: creating
  // a fresh verifier on every tap threw "reCAPTCHA already rendered" on
  // the second OTP request, and a failed attempt left a stale verifier
  // behind, so every retry failed the same way.
  const verifierRef = useRef(null)
  const requestOtp = useCallback(async (phone) => {
    if (DEMO_MODE) return { demo: true, code: DEMO_OTP }
    try {
      const { auth } = await loadFirebase()
      const { RecaptchaVerifier, signInWithPhoneNumber } = await import('firebase/auth')
      if (!verifierRef.current) {
        verifierRef.current = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'invisible' })
      }
      const confirmation = await signInWithPhoneNumber(auth, `+91${phone}`, verifierRef.current)
      return { demo: false, confirmation }
    } catch (e) {
      const code = String(e?.code || '')
      const smsBlocked = code === 'auth/billing-not-enabled' || code === 'auth/operation-not-allowed' || code === 'auth/quota-exceeded' || code === 'auth/invalid-phone-number' || code === 'auth/too-many-requests' || code === 'auth/captcha-check-failed' || code === 'auth/network-request-failed'
      if (!smsBlocked) throw e
      try { verifierRef.current?.clear?.(); verifierRef.current = null } catch { /* ignore */ }
      try { window.grecaptcha?.reset?.() } catch { /* ignore */ }
      return { demo: true, code: DEMO_OTP, fallback: true, reason: code }
    }
  }, [])

  // Best-effort: persist the retailer profile to Firestore so the Admin
  // "Retailers" list (and block/unblock, delivery-profile sync) sees every
  // retailer that logs in. Works when the login is a real Firebase sign-in;
  // in fallback-OTP mode there is no Firebase auth, so the write is denied
  // and silently skipped (the local profile still works on this phone).
  const persistRetailer = useCallback(async (user) => {
    if (!isFirebaseReady() || !user?.id) return
    try {
      const { db } = await loadFirebase()
      const { doc, setDoc } = await import('firebase/firestore')
      await setDoc(doc(db, 'retailers', user.id), { ...user, updatedAt: Date.now() }, { merge: true })
    } catch { /* local profile already saved */ }
  }, [])

  // --- password auth (OTP login hata diya gaya — login ab password se) ---
  // Hash = SHA-256(phone + ':' + password). Plaintext password kabhi save
  // nahi hota — na localStorage mein, na Firestore mein. Sign-up par hash
  // retailer record mein jata hai (local + Firestore best-effort via
  // persistRetailer). Login par hash compare hota hai. Firebase Auth
  // session is flow mein use nahi hota (SMS/Blaze band hai) — isiliye
  // Live Mode mein bhi login local hash se hota hai, jaise pehle fallback
  // OTP mode mein orders local save hote the.
  // Cart swap helper (login/signup dono mein same): outgoing account ki
  // cart uske phone par stash karo, naye account ki apni cart load karo
  // (guest cart tabhi carry hoti hai jab naye account ki koi saved cart na ho).
  const swapCartFor = (s, phone) => {
    const oldKey = s.session?.phone || 'guest'
    const hadSession = !!s.session
    const carts = { ...s.carts, [oldKey]: s.cart }
    const nextCart = (hadSession || carts[phone] !== undefined) ? (carts[phone] || {}) : s.cart
    return { carts, nextCart }
  }

  const signUp = useCallback(async (profile) => {
    const shopName = String(profile?.shopName || '').trim()
    const ownerName = String(profile?.ownerName || '').trim()
    const email = String(profile?.email || '').trim().toLowerCase()
    const phone = normalizePhone(profile?.phone)
    const password = String(profile?.password || '')
    const confirmPassword = String(profile?.confirmPassword || '')
    if (!shopName) throw new Error('Dukaan ka naam likhna zaroori hai.')
    if (!isValidPhone(phone)) throw new Error('Sahi 10-digit mobile number daalein (6 se 9 se shuru).')
    if (email && !isValidEmail(email)) throw new Error('Sahi email daalein (jaise naam@gmail.com).')
    if (password.length < 6) throw new Error('Password kam se kam 6 characters ka hona chahiye.')
    if (password !== confirmPassword) throw new Error('Dono password ek jaise nahi hain.')
    if (!profile?.declared18 || !profile?.declared100Yard) throw new Error('Dono declarations tick karna zaroori hai (18+ aur school se 100-yard doori).')
    if (state.retailers.some((r) => r.phone === phone)) {
      throw new Error('Is number par account pehle se hai — Login karein ya Forgot Password use karein.')
    }
    const passwordHash = await hashPassword(phone, password)
    const user = {
      id: `RET-${phone}`, phone, shopName, ownerName, email,
      tradeId: '', declared18: true, declared100Yard: true,
      tobaccoEligible: true, blocked: false, passwordHash, createdAt: Date.now(),
    }
    // Auto-login: ek hi setState mein session + retailers set karo, taaki
    // catalog turant unlock ho jaye — bina refresh ke saare tobacco SKUs khul jayein.
    // (Session mein hash nahi rakha jata — hash sirf retailers record mein rehta hai.)
    setState((s) => {
      const { carts, nextCart } = swapCartFor(s, phone)
      const { passwordHash: _h, ...sessionUser } = user
      return {
        ...s,
        session: sessionUser,
        retailers: [...s.retailers, user],
        cart: nextCart,
        carts: { ...carts, [phone]: nextCart },
      }
    })
    persistRetailer(user)
    return user
  }, [state.retailers, persistRetailer])

  const loginWithPassword = useCallback(async (identifier, password) => {
    const retailer = findRetailer(state.retailers, identifier)
    if (!retailer) throw new Error('Is number/email par account nahi hai — pehle Sign Up karein.')
    if (retailer.blocked === true) throw new Error('Aapka account block hai — owner se sampark karein.')
    if (!retailer.passwordHash) {
      throw new Error('Is account ka password abhi set nahi hai — Forgot Password se naya password banayein.')
    }
    const hash = await hashPassword(retailer.phone, password)
    if (hash !== retailer.passwordHash) throw new Error('Galat password, dobara try karein.')
    const { passwordHash: _h, ...sessionUser } = retailer
    const user = { ...sessionUser, tobaccoEligible: true }
    setState((s) => {
      const { carts, nextCart } = swapCartFor(s, retailer.phone)
      return {
        ...s,
        session: user,
        retailers: s.retailers.map((r) => (r.phone === retailer.phone ? { ...r, tobaccoEligible: true } : r)),
        cart: nextCart,
        carts: { ...carts, [retailer.phone]: nextCart },
      }
    })
    return user
  }, [state.retailers])

  // Forgot Password: registered mobile/email -> OTP -> naya password.
  // OTP wahi requestOtp hai (Demo Mode mein 123456; Live Mode mein SMS try
  // karke Demo OTP fallback). Reset ke baad auto-login NAHI hota — user
  // naye password se Login tab par login karta hai.
  const requestForgotOtp = useCallback(async (identifier) => {
    const retailer = findRetailer(state.retailers, identifier)
    if (!retailer) throw new Error('Is number/email par account nahi hai — pehle Sign Up karein.')
    const res = await requestOtp(retailer.phone)
    return { phone: retailer.phone, ...res }
  }, [state.retailers, requestOtp])

  const verifyForgotOtp = useCallback(async (code, confirmation) => {
    if (confirmation) {
      await confirmation.confirm(String(code || ''))
      return true
    }
    if (String(code || '') !== DEMO_OTP) throw new Error('Galat OTP — Demo code 123456 hai.')
    return true
  }, [])

  const resetPassword = useCallback(async (phone, newPassword, confirmPassword) => {
    const cleanPhone = normalizePhone(phone)
    if (String(newPassword || '').length < 6) throw new Error('Password kam se kam 6 characters ka hona chahiye.')
    if (newPassword !== confirmPassword) throw new Error('Dono password ek jaise nahi hain.')
    const retailer = (state.retailers || []).find((r) => r.phone === cleanPhone)
    if (!retailer) throw new Error('Is number par account nahi hai — pehle Sign Up karein.')
    const passwordHash = await hashPassword(cleanPhone, newPassword)
    const updated = { ...retailer, passwordHash }
    setState((s) => ({ ...s, retailers: s.retailers.map((r) => (r.phone === cleanPhone ? updated : r)) }))
    persistRetailer(updated)
    return true
  }, [state.retailers, persistRetailer])

  const logout = useCallback(() => {
    // Admin unlock is session-scoped — logging out ends it.
    try { sessionStorage.removeItem(ADMIN_SESSION_KEY) } catch { /* ignore */ }
    // The cart is stashed under this phone number and cleared, so the next
    // account logging in on this phone never sees it — logging back in as
    // the same phone restores it (a normal reload keeps the session, so
    // the cart is never lost that way).
    setState((s) => {
      const key = s.session?.phone || 'guest'
      return { ...s, session: null, cart: {}, carts: { ...s.carts, [key]: s.cart } }
    })
  }, [])

  // Admin login: username + password. The password is checked as a SHA-256
  // hash against VITE_ADMIN_PASSWORD_SHA256 (set in Vercel env vars) — the
  // old 4-digit PIN no longer unlocks Admin anywhere. Session-scoped: a
  // fresh tab must log in again. The username+password alone is the gate
  // (no retailer-login prerequisite).
  const loginAsAdmin = useCallback(async (username, password) => {
    if (!ADMIN_PASSWORD_SHA256) throw new Error('Admin password set nahi hai — owner se sampark karein.')
    if (String(username || '').trim() !== ADMIN_USERNAME) throw new Error('Galat username ya password.')
    const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(password || '')))
    const hashHex = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, '0')).join('')
    if (hashHex !== ADMIN_PASSWORD_SHA256.toLowerCase()) throw new Error('Galat username ya password.')
    // Session-scoped unlock: a fresh tab must ask for the login again.
    // (No retailer-login requirement: the username+password alone is the
    // gate — the earlier extra check blocked the owner when he opened
    // /admin in a browser where he wasn't logged in as a retailer.)
    try { sessionStorage.setItem(ADMIN_SESSION_KEY, '1') } catch { /* ignore */ }
    setState((s) => ({ ...s, session: { ...(s.session || { phone: 'admin', shopName: 'Owner' }), isAdmin: true } }))
    return true
  }, [])

  // --- orders ---
  const placeOrder = useCallback(async (payMode, deliveryDetails) => {
    // A blocked retailer cannot order at all.
    if (session?.blocked) throw new Error('Aapka account block hai — order place nahi ho sakta. Owner se sampark karein.')
    const t = cartTotals(products, cart)
    // Skip cart lines whose SKU no longer exists (deleted in Admin while
    // it sat in the cart) — lineTotals would throw on an undefined SKU
    // and the whole order would fail.
    const items = Object.entries(cart).map(([skuId, qty]) => {
      const sku = products.find((p) => p.id === skuId)
      if (!sku) return null
      const lt = lineTotals(sku, qty)
      return { skuId, qty, rate: lt.rate, total: lt.total }
    }).filter(Boolean)
    const delivery = {
      address: String(deliveryDetails?.address || state.delivery?.address || '').trim(),
      landmark: String(deliveryDetails?.landmark || state.delivery?.landmark || '').trim(),
      lat: deliveryDetails?.lat ?? state.delivery?.lat ?? null,
      lng: deliveryDetails?.lng ?? state.delivery?.lng ?? null,
      mapsUrl: String(deliveryDetails?.mapsUrl || state.delivery?.mapsUrl || ''),
      altPhone: String(deliveryDetails?.altPhone || state.delivery?.altPhone || '').replace(/\D/g, '').slice(0, 10),
      email: String(deliveryDetails?.email || state.delivery?.email || '').trim(),
      note: String(deliveryDetails?.note || state.delivery?.note || '').trim(),
    }
    const order = {
      id: `PT-${Date.now().toString().slice(-6)}`,
      uid: session?.id || null, // Firebase uid — firestore.rules uses this for own-order reads
      phone: session?.phone || 'guest',
      shopName: session?.shopName || 'Guest Dukaan',
      items,
      delivery,
      deliveryFee: 0, grandTotal: t.total,
      payMode, status: 'Placed', createdAt: Date.now(),
      // Strictly Cash / UPI on Delivery only. Payment is
      // marked received by the owner (Admin) after delivery.
      paymentReceived: false, paymentMethod: '',
    }
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { collection, addDoc } = await import('firebase/firestore')
        const ref = await addDoc(collection(db, 'orders'), order)
        order.id = ref.id
      } catch (e) {
        console.error('[PanTrade] Firestore order save failed, saving locally:', e)
      }
    }
    setState((s) => withCart({ ...s, orders: [order, ...s.orders], lastOrder: order, delivery }, {}))
    return order
  }, [products, cart, session, state.delivery])

  const repeatOrder = useCallback((order) => {
    setState((s) => {
      const next = { ...s.cart }
      order.items.forEach((it) => {
        const sku = s.products.find((p) => p.id === it.skuId)
        if (sku) next[it.skuId] = Math.max(sku.moq, Math.min(sku.stock, it.qty))
      })
      return withCart(s, next)
    })
    showToast('Order repeat ho gaya — cart check karein.')
  }, [showToast])

  const updateOrderStatus = useCallback(async (orderId, action) => {
    const status = ADMIN_ACTION_TO_STATUS[action] || action
    setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === orderId ? { ...o, status } : o)) }))
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, updateDoc } = await import('firebase/firestore')
        await updateDoc(doc(db, 'orders', orderId), { status })
      } catch { /* local state already updated */ }
    }
  }, [])

  // --- retailer self-cancel: only while Placed and < 10 minutes old ---
  const cancelOrder = useCallback(async (orderId) => {
    const order = orders.find((o) => o.id === orderId)
    if (!order) return false
    if (order.status !== 'Placed') return false
    if (Date.now() - order.createdAt >= 10 * 60 * 1000) return false
    setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === orderId ? { ...o, status: 'Cancelled' } : o)) }))
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, updateDoc } = await import('firebase/firestore')
        await updateDoc(doc(db, 'orders', orderId), { status: 'Cancelled' })
      } catch { /* local state already updated */ }
    }
    return true
  }, [orders])

  // --- owner: mark payment received (Cash / UPI only). method '' clears it. ---
  const markPaymentReceived = useCallback(async (orderId, method) => {
    const received = !!method
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) => (o.id === orderId ? { ...o, paymentReceived: received, paymentMethod: received ? method : '' } : o)),
    }))
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, updateDoc } = await import('firebase/firestore')
        await updateDoc(doc(db, 'orders', orderId), { paymentReceived: received, paymentMethod: received ? method : '' })
      } catch { /* local state already updated */ }
    }
  }, [])

  // --- admin: products ---
  // Every product write splits purchaseCost out of the product: the public
  // `products` doc gets the cost-free product, the cost goes to the
  // admin-only `admin_costs/{skuId}` doc via writeAdminCost().
  const updateProduct = useCallback(async (skuId, patch) => {
    const { purchaseCost, ...productPatch } = patch || {}
    // updatedAt stamps Admin edits so the Firestore merge (mergeRows) can
    // tell them apart from older seeded rows.
    const stamped = { ...productPatch, updatedAt: Date.now() }
    setState((s) => ({ ...s, products: s.products.map((p) => (p.id === skuId ? { ...p, ...stamped } : p)) }))
    if (purchaseCost !== undefined) await writeAdminCost(skuId, purchaseCost)
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, updateDoc } = await import('firebase/firestore')
        await updateDoc(doc(db, 'products', skuId), stamped)
      } catch { /* local state already updated */ }
    }
  }, [writeAdminCost])

  const addProduct = useCallback(async (product) => {
    const { purchaseCost, ...rest } = product || {}
    const sku = { ...rest, id: rest.id || `SKU-${Date.now().toString().slice(-6)}`, createdAt: Date.now(), updatedAt: Date.now() }
    setState((s) => ({ ...s, products: [...s.products, sku] }))
    if (purchaseCost !== undefined) await writeAdminCost(sku.id, purchaseCost)
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, setDoc } = await import('firebase/firestore')
        await setDoc(doc(db, 'products', sku.id), sku)
      } catch { /* local state already updated */ }
    }
    return sku
  }, [writeAdminCost])

  // Bulk import (Admin): upsert by id — existing id updates, new id adds.
  // Default is add/update; nothing is deleted unless the caller says so.
  const bulkImportProducts = useCallback(async (validProducts) => {
    let added = 0
    let updated = 0
    const existingIds = new Set(products.map((p) => p.id))
    const next = [...products]
    const costWrites = []
    // Keep the final id of every row (generated ones included) so the
    // Firestore write below targets the SAME docs as the local upsert.
    // (Earlier bug: the Firestore write re-derived ids by product name,
    // so id-less rows were silently skipped in Firestore while the local
    // catalog kept them — the two catalogs drifted apart.)
    const finalSkus = []
    validProducts.forEach((p) => {
      const { purchaseCost, ...rest } = p || {}
      const sku = { ...rest, id: rest.id || `SKU-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`, updatedAt: Date.now() }
      if (purchaseCost !== undefined) costWrites.push([sku.id, purchaseCost])
      const idx = next.findIndex((x) => x.id === sku.id)
      if (idx >= 0) { next[idx] = { ...next[idx], ...sku }; updated++ }
      else { next.push(sku); added++ }
      finalSkus.push(sku)
    })
    setState((s) => ({ ...s, products: next }))
    for (const [skuId, cost] of costWrites) await writeAdminCost(skuId, cost)
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, setDoc } = await import('firebase/firestore')
        await Promise.all(finalSkus.map((sku) => {
          const { purchaseCost, ...rest } = sku || {}
          return setDoc(doc(db, 'products', sku.id), rest, { merge: true })
        }))
      } catch { /* local state already updated */ }
    }
    return { added, updated, total: validProducts.length }
  }, [products, writeAdminCost])

  const deleteProduct = useCallback(async (skuId) => {
    setState((s) => {
      const nextCosts = { ...s.costs }
      delete nextCosts[skuId]
      return { ...s, products: s.products.filter((p) => p.id !== skuId), costs: nextCosts }
    })
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, deleteDoc } = await import('firebase/firestore')
        await Promise.all([
          deleteDoc(doc(db, 'products', skuId)),
          deleteDoc(doc(db, 'admin_costs', skuId)),
        ])
      } catch { /* local state already updated */ }
    }
  }, [])

  const uploadProductPhoto = useCallback(async (file) => {
    if (isFirebaseReady()) {
      try {
        const { storage } = await loadFirebase()
        if (storage) {
          const { ref, uploadBytes, getDownloadURL } = await import('firebase/storage')
          const path = `products/${Date.now()}-${file.name}`
          const snap = await uploadBytes(ref(storage, path), file)
          return await getDownloadURL(snap.ref)
        }
      } catch { /* fall through to the local data-URL path */ }
    }
    // Demo Mode (or Live Mode photo upload failed): store as a data URL (local only)
    return await new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = reject
      r.readAsDataURL(file)
    })
  }, [])

  // --- admin: retailer block ---
  // Login auto-unlocks tobacco, so there is no approval queue any more.
  // The owner can still block a retailer: a blocked retailer cannot place
  // orders and their tobacco access locks again (tobacco leaves the cart).
  const setRetailerBlocked = useCallback(async (retailerId, blocked) => {
    setState((s) => {
      const isMe = s.session && (s.session.id === retailerId || s.session.phone === retailerId)
      const next = { ...s.cart }
      if (blocked && isMe) s.products.filter((p) => p.isTobacco).forEach((p) => delete next[p.id])
      return {
        ...s,
        cart: next,
        retailers: s.retailers.map((r) =>
          r.id === retailerId || r.phone === retailerId ? { ...r, blocked, tobaccoEligible: !blocked } : r,
        ),
        session: isMe ? { ...s.session, blocked, tobaccoEligible: !blocked } : s.session,
      }
    })
    if (isFirebaseReady()) {
      try {
        const { db } = await loadFirebase()
        const { doc, updateDoc } = await import('firebase/firestore')
        await updateDoc(doc(db, 'retailers', retailerId), { blocked, tobaccoEligible: !blocked })
      } catch { /* local state already updated */ }
    }
  }, [])

  const value = {
    demoMode: DEMO_MODE, fbLive, lang, setLang,
    products, costs: state.costs, orders, retailers: state.retailers,
    session, cart, totals, deliveryFee, grandTotal, lastOrder: state.lastOrder,
    delivery: state.delivery, saveDelivery,
    toast, showToast,
    setQty, addToCart, decrementQty, clearCart,
    requestOtp, signUp, loginWithPassword, requestForgotOtp, verifyForgotOtp, resetPassword,
    authModal, openAuth, closeAuth, logout, loginAsAdmin,
    placeOrder, repeatOrder, updateOrderStatus, cancelOrder, markPaymentReceived,
    updateProduct, addProduct, bulkImportProducts, deleteProduct, uploadProductPhoto, setRetailerBlocked,
  }
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}
