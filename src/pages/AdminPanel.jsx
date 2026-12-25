// PanTrade B2B — Owner Admin Panel (/admin, protected route).
// Username + password login (SHA-256 hash in VITE_ADMIN_PASSWORD_SHA256).
// Bina sahi username-password ke Admin panel nahi khulta — na direct URL
// se, na logo 5-tap se. Unlock sirf is tab/session ke liye hota hai.
import { useMemo, useState } from 'react'
import { Banknote, Ban, Check, FileDown, ImagePlus, Lock, MapPin, MessageCircle, Package, Phone, Plus, Trash2, Truck, Upload } from 'lucide-react'
import { useStore } from '../lib/store'
import { AuthButtons, LangToggle, TopTabBar } from '../App'
import { ADMIN_ACTION_TO_STATUS, LOW_STOCK_THRESHOLD, NEXT_ADMIN_ACTION } from '../lib/seed'
import { buildCsvTemplate, buildJsonTemplate, parseImportText } from '../lib/import'
import { inr, ownerProfit } from '../lib/money'
import { groupOrdersByArea } from '../lib/delivery'
import { computeReorderList } from '../lib/reorder'
import ConfirmDialog from '../components/ConfirmDialog'

const EMPTY_PRODUCT = {
  name: '', pack: '', category: 'PAAN_MASALA', catLabel: 'Paan Masala', hsn: '',
  packUnit: 'Pack', moq: 1, step: 1, rspMrp: 0, baseRate: 0,
  bulkThreshold: 10, bulkRate: 0,
  stock: 0, isTobacco: false, imageUrl: '',
  // purchaseCost is OPTIONAL and strictly Admin-only — never shown in the
  // retailer app, Quick-View, cart, or WhatsApp message.
  purchaseCost: '',
}

// "Aaj ki Trip" mein sirf aaj ke khule orders aate hain.
const TRIP_OPEN_STATUSES = ['Placed', 'Packed', 'Out for Delivery']

// Admin order card (Orders tab mein use hota hai — open orders area-wise
// grouped dikhte hain, Delivered/Cancelled alag section mein).
function AdminOrderCard({ o, products, mapsHrefFor, statusUpdateText, markPaymentReceived, showToast, onStatus }) {
  return (
<article key={o.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold text-slate-900 dark:text-white">{o.id} · {o.shopName}</p>
                  <p className="text-xs text-slate-500">{o.phone} · {new Date(o.createdAt).toLocaleString('en-IN')} · {o.payMode}</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">{o.status}</span>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Picking: {o.items.map((it) => {
                  const sku = products.find((p) => p.id === it.skuId)
                  return `${sku ? sku.name : it.skuId} × ${it.qty}`
                }).join(' · ')}
              </p>
              <p className="mt-1 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">Total {inr(o.grandTotal)}</p>
              {o.delivery && (o.delivery.address || o.delivery.mapsUrl) && (
                <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
                  <p className="font-bold text-slate-900 dark:text-white">Delivery Address</p>
                  <p>{o.delivery.address}{o.delivery.landmark ? `, ${o.delivery.landmark}` : ''}</p>
                  {o.delivery.altPhone && <p>Alternate No: +91 {o.delivery.altPhone}</p>}
                  {o.delivery.email && <p>Email: {o.delivery.email}</p>}
                  {o.delivery.note && <p>Note: {o.delivery.note}</p>}
                  {mapsHrefFor(o.delivery) && (
                    <a href={mapsHrefFor(o.delivery)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                      <MapPin size={13} /> Maps Mein Kholein
                    </a>
                  )}
                </div>
              )}
              {/* 1-tap Call / WhatsApp status update + Payment Received (Cash/UPI only) */}
              <div className="mt-3 flex flex-wrap gap-2">
                {/^\d{10}$/.test(String(o.phone || '').replace(/\D/g, '')) && (
                  <>
                    <a href={`tel:+91${String(o.phone).replace(/\D/g, '')}`} className="flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                      <Phone size={13} /> Call Karein
                    </a>
                    <a
                      href={`https://wa.me/91${String(o.phone).replace(/\D/g, '')}?text=${encodeURIComponent(statusUpdateText(o))}`}
                      target="_blank" rel="noreferrer"
                      className="flex items-center gap-1 rounded-xl bg-[#128c4a] px-3 py-2 text-xs font-bold text-white"
                    >
                      <MessageCircle size={13} /> WhatsApp Status Update
                    </a>
                  </>
                )}
                {o.paymentReceived ? (
                  <span className="flex items-center gap-1 rounded-xl bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                    <Banknote size={13} /> Payment Received — {o.paymentMethod || o.payMode}
                    <button onClick={() => { markPaymentReceived(o.id, ''); showToast('Payment mark hata diya.') }} className="ml-1 underline">Undo</button>
                  </span>
                ) : (
                  <>
                    {/* Payment receipt is restricted to the order's own pay
                        mode (bug fix: a COD order could be marked UPI with
                        no validation). Only the matching button is shown. */}
                    <span className="w-full text-[11px] font-semibold text-slate-500">Payment mode: {o.payMode}</span>
                    {!/upi/i.test(o.payMode || '') && (
                      <button onClick={() => { markPaymentReceived(o.id, 'Cash'); showToast(`${o.id} — Cash payment received.`) }} className="flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-300 dark:bg-white/10 dark:text-white dark:ring-white/20">
                        <Banknote size={13} /> Cash Mila
                      </button>
                    )}
                    {/upi/i.test(o.payMode || '') && (
                      <button onClick={() => { markPaymentReceived(o.id, 'UPI'); showToast(`${o.id} — UPI payment received.`) }} className="flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-300 dark:bg-white/10 dark:text-white dark:ring-white/20">
                        <Banknote size={13} /> UPI Mila
                      </button>
                    )}
                  </>
                )}
              </div>
              {/* Status flow, sequence-gated: only the NEXT valid step is
                  offered (with a confirm), and Delivered/Cancelled orders
                  show no further buttons. The old 'Accept' button mapped to
                  'Placed' — the status the order already had — so it only
                  toasted and changed nothing; it is gone. */}
              <div className="mt-3 flex flex-wrap gap-2">
                {NEXT_ADMIN_ACTION[o.status] ? (
                  <button onClick={() => onStatus(o, NEXT_ADMIN_ACTION[o.status])} className="flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                    {NEXT_ADMIN_ACTION[o.status] === 'Dispatch' ? <Truck size={13} /> : <Check size={13} />} {NEXT_ADMIN_ACTION[o.status]}
                  </button>
                ) : (
                  <span className="text-xs font-bold text-slate-500">
                    {o.status === 'Delivered' ? 'Order deliver ho gaya — aage koi step nahi.' : 'Order cancelled hai — aage koi step nahi.'}
                  </span>
                )}
              </div>
            </article>
  )
}

// "Aaj ki Trip" order card: delivery ke waqt owner ko jo chahiye — dukaan,
// phone (1-tap Call), address + Maps, items, Total, payment status (sirf
// dikhata hai — payment mark karne ka button Orders tab mein hi hai, yahan
// duplicate nahi) aur ek bada "Delivered Kar Diya" button (confirm ke saath,
// seedha Delivered — Pack/Dispatch skip karke, kyunki owner khud delivery
// karke aaya hai).
function TripOrderCard({ o, products, mapsHrefFor, onDelivered }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-extrabold text-slate-900 dark:text-white">{o.id} · {o.shopName}</p>
          <p className="text-xs text-slate-500">{o.phone} · {new Date(o.createdAt).toLocaleString('en-IN')} · {o.status}</p>
        </div>
        <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">{o.status}</span>
      </div>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        {o.items.map((it) => {
          const sku = products.find((p) => p.id === it.skuId)
          return `${sku ? sku.name : it.skuId} × ${it.qty}`
        }).join(' · ')}
      </p>
      <p className="mt-1 text-sm font-extrabold text-emerald-700 dark:text-emerald-300">Total Payable {inr(o.grandTotal)}</p>
      <p className="mt-1 text-xs font-bold text-slate-600 dark:text-slate-300">
        Payment: {o.payMode} · {o.paymentReceived ? `Payment mil gaya — ${o.paymentMethod || o.payMode}` : 'Payment abhi nahi mila'}
      </p>
      {o.delivery && (o.delivery.address || o.delivery.mapsUrl) && (
        <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
          <p className="font-bold text-slate-900 dark:text-white">Delivery Address</p>
          <p>{o.delivery.address}{o.delivery.landmark ? `, ${o.delivery.landmark}` : ''}</p>
          {o.delivery.note && <p>Note: {o.delivery.note}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {/^\d{10}$/.test(String(o.phone || '').replace(/\D/g, '')) && (
              <a href={`tel:+91${String(o.phone).replace(/\D/g, '')}`} className="flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                <Phone size={13} /> Call Karein
              </a>
            )}
            {mapsHrefFor(o.delivery) && (
              <a href={mapsHrefFor(o.delivery)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                <MapPin size={13} /> Maps Mein Kholein
              </a>
            )}
          </div>
        </div>
      )}
      <button onClick={() => onDelivered(o)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-extrabold text-white">
        <Check size={17} /> Delivered Kar Diya
      </button>
    </article>
  )
}

export default function AdminPanel() {
  const { session, demoMode, loginAsAdmin, products, costs, orders, retailers, updateOrderStatus, updateProduct, addProduct, bulkImportProducts, deleteProduct, uploadProductPhoto, setRetailerBlocked, showToast, markPaymentReceived } = useStore()
  const [adminUser, setAdminUser] = useState('')
  const [adminPass, setAdminPass] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)
  const [tab, setTab] = useState('trip')
  const [form, setForm] = useState(EMPTY_PRODUCT)
  const [editingId, setEditingId] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [importText, setImportText] = useState('')
  const [importResults, setImportResults] = useState(null)
  const [importError, setImportError] = useState('')
  const [importing, setImporting] = useState(false)
  const [adminQuery, setAdminQuery] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null) // product awaiting delete confirm
  const filteredProducts = useMemo(() => {
    const q = adminQuery.trim().toLowerCase()
    if (!q) return products
    return products.filter((p) => (p.name + ' ' + p.hsn + ' ' + p.catLabel + ' ' + p.category).toLowerCase().includes(q))
  }, [products, adminQuery])

  const downloadTemplate = (kind) => {
    const text = kind === 'csv' ? buildCsvTemplate() : buildJsonTemplate()
    const blob = new Blob([text], { type: kind === 'csv' ? 'text/csv' : 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = kind === 'csv' ? 'pantrade-product-template.csv' : 'pantrade-product-template.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const runImportPreview = () => {
    const parsed = parseImportText(importText)
    if (parsed.error) { setImportError(parsed.error); setImportResults(null); return }
    setImportError('')
    setImportResults(parsed.results)
  }

  const confirmImport = async () => {
    const valid = (importResults || []).filter((r) => r.product).map((r) => r.product)
    if (!valid.length) { showToast('Import karne layak koi sahi row nahi hai.'); return }
    setImporting(true)
    try {
      const res = await bulkImportProducts(valid)
      showToast(`Import ho gaya — ${res.added} naye, ${res.updated} update. Total products: ${products.length + res.added}`)
      setImportResults(null)
      setImportText('')
    } finally {
      setImporting(false)
    }
  }

  const isAdmin = !!session?.isAdmin
  const todayTotal = useMemo(
    () => orders.filter((o) => new Date(o.createdAt).toDateString() === new Date().toDateString())
      // Sale = sirf products ka yog (items ke totals se) — koi delivery fee nahi.
      .reduce((s, o) => s + (o.items || []).reduce((a, it) => a + (it.total || 0), 0), 0),
    [orders],
  )
  // Owner private analytics (Admin only): today's sale + Owner Net Profit
  // = Total Wholesale - Purchase Cost, for today's orders only. Costs come
  // from the admin-only costs map (admin_costs in Live Mode), never from
  // the public products collection.
  const todayStats = useMemo(() => ownerProfit(orders, products, { todayOnly: true, costs }), [orders, products, costs])
  const blockedCount = retailers.filter((r) => r.blocked).length
  const [statusTarget, setStatusTarget] = useState(null) // { order, action } for the status confirm dialog

  // Status-aware WhatsApp update text (bug fix: the old text always said
  // the order had "nikal gaya" even while it was still Placed).
  const statusUpdateText = (o) => ({
    Placed: `Aapka PanTrade order #${o.id} mil gaya hai, pack karke bhej rahe hain. Maal aur payment ready rakhein.`,
    Packed: `Aapka PanTrade order #${o.id} pack ho gaya hai, jald delivery ke liye niklega. Maal aur payment ready rakhein.`,
    'Out for Delivery': `Aapka PanTrade order #${o.id} delivery ke liye nikal gaya hai, maal aur payment ready rakhein.`,
    Delivered: `Aapka PanTrade order #${o.id} deliver ho gaya hai. Dhanyavaad!`,
    Cancelled: `Aapka PanTrade order #${o.id} cancel ho gaya hai.`,
  }[o.status] || `Aapka PanTrade order #${o.id} ka status update: ${o.status}.`)

  // Maps link for an order: the GPS mapsUrl when present, otherwise a
  // Google Maps search on the delivery address (so the button is always
  // there when an address exists).
  const mapsHrefFor = (d) => d?.mapsUrl || (d?.address
    ? `https://maps.google.com/?q=${encodeURIComponent([d.address, d.landmark].filter(Boolean).join(', '))}`
    : '')

  // Low stock (stock <= threshold) + Master Picking List (all open orders'
  // items consolidated by SKU with total quantities).
  const lowStock = useMemo(
    () => [...products].filter((p) => (p.stock ?? 0) <= LOW_STOCK_THRESHOLD).sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0)),
    [products],
  )
  const pickingList = useMemo(() => {
    const map = new Map()
    orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Delivered').forEach((o) => {
      (o.items || []).forEach((it) => {
        const cur = map.get(it.skuId) || { skuId: it.skuId, qty: 0, orderIds: [] }
        cur.qty += it.qty
        cur.orderIds.push(o.id)
        map.set(it.skuId, cur)
      })
    })
    return [...map.values()].sort((a, b) => b.qty - a.qty)
  }, [orders])
  const openOrdersCount = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Delivered').length

  // Delivery Batching: open orders area ke hisab se grouped (ek trip = ek area).
  const openOrders = useMemo(() => orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Delivered'), [orders])
  const closedOrders = useMemo(() => orders.filter((o) => o.status === 'Cancelled' || o.status === 'Delivered'), [orders])
  const areaGroups = useMemo(() => groupOrdersByArea(openOrders), [openOrders])
  // Smart Reorder: pichle 30 din ki bikri se reorder point nikalta hai.
  const reorderInfo = useMemo(() => computeReorderList(products, orders), [products, orders])

  // "Aaj ki Trip": sirf aaj ke khule orders (Placed / Packed / Out for
  // Delivery), area ke hisab se grouped — ek trip = ek area. Owner khud
  // delivery karta hai, isliye ye uski subah ki checklist hai. Delivered
  // hote hi order list se hat jata hai aur progress badhti hai.
  const tripToday = useMemo(() => orders.filter((o) => new Date(o.createdAt).toDateString() === new Date().toDateString()), [orders])
  const tripOpen = useMemo(() => tripToday.filter((o) => TRIP_OPEN_STATUSES.includes(o.status)), [tripToday])
  const tripDeliveredCount = tripToday.filter((o) => o.status === 'Delivered').length
  const tripGroups = useMemo(() => groupOrdersByArea(tripOpen), [tripOpen])
  // Aaj collect karna hai: aaj ke khule orders mein se sirf wo jin ki payment abhi nahi mili.
  const tripCollect = useMemo(() => tripOpen.filter((o) => !o.paymentReceived).reduce((s, o) => s + (o.grandTotal || 0), 0), [tripOpen])
  // Pichle din ke khule orders Trip mein nahi aate — owner ko batana zaroori hai ki wo Order Queue mein hain.
  const tripOlderOpenCount = useMemo(() => orders.filter((o) => new Date(o.createdAt).toDateString() !== new Date().toDateString() && TRIP_OPEN_STATUSES.includes(o.status)).length, [orders])

  if (!isAdmin) {
    return (
      <div className="mx-auto min-h-screen w-full max-w-md px-4 pb-24">
        {/* Sticky tab bar directly under the top header */}
        <div className="sticky top-0 z-30 -mx-4 bg-[#f2f5f1]/90 px-4 py-2 backdrop-blur dark:bg-[#0b1410]/90">
          {/* Auth buttons + lang toggle yahin — scrollable tab row se bahar. */}
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-emerald-900 dark:text-emerald-200">PanTrade <span className="text-amber-600">B2B</span></span>
            <span className="flex shrink-0 items-center gap-1.5"><AuthButtons /><LangToggle /></span>
          </div>
          <TopTabBar />
        </div>
        <div className="flex min-h-[70vh] flex-col items-center justify-center">
        <Lock size={40} className="text-emerald-700 dark:text-emerald-300" />
        <h1 className="mt-3 text-xl font-extrabold text-slate-900 dark:text-white">Owner Admin Panel</h1>
        <p className="mt-1 text-center text-sm text-slate-500">
          Admin access ke liye owner username aur password daalein.
        </p>
        <div className="mt-4 w-full space-y-2">
          <input value={adminUser} onChange={(e) => setAdminUser(e.target.value)} placeholder="Username" autoComplete="username" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-base dark:border-white/20 dark:bg-white/5 dark:text-white" />
          <input value={adminPass} onChange={(e) => setAdminPass(e.target.value)} type="password" placeholder="Password" autoComplete="current-password" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-base dark:border-white/20 dark:bg-white/5 dark:text-white" />
          {loginError && <p className="text-center text-sm font-semibold text-red-600">{loginError}</p>}
          <button
            disabled={loginBusy}
            onClick={async () => {
              setLoginError('')
              setLoginBusy(true)
              try { await loginAsAdmin(adminUser, adminPass); showToast('Admin unlock ho gaya.') }
              catch (e) { setLoginError(e.message) }
              finally { setLoginBusy(false) }
            }}
            className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {loginBusy ? 'Check kar rahe hain…' : 'Admin Login Karein'}
          </button>
        </div>
        </div>
      </div>
    )
  }

  const saveProduct = async () => {
    if (!form.name.trim()) { showToast('Product ka naam zaroori hai.'); return }
    const payload = {
      ...form,
      rspMrp: Number(form.rspMrp) || 0, baseRate: Number(form.baseRate) || 0,
      bulkRate: Number(form.bulkRate) || 0, bulkThreshold: Number(form.bulkThreshold) || 1,
      // MOQ removed: every SKU is moq 1 / step 1, whatever the form says.
      moq: 1, step: 1,
      stock: Number(form.stock) || 0,
      // Optional, Admin-only purchase cost (0 = not set; excluded from owner profit).
      purchaseCost: form.purchaseCost === '' || form.purchaseCost == null ? 0 : Number(form.purchaseCost) || 0,
    }
    if (editingId) {
      await updateProduct(editingId, payload)
      showToast('Product update ho gaya.')
    } else {
      await addProduct(payload)
      showToast('Naya product add ho gaya.')
    }
    setForm(EMPTY_PRODUCT)
    setEditingId(null)
  }

  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadProductPhoto(file)
      setForm((f) => ({ ...f, imageUrl: url }))
      showToast('Photo upload ho gayi.')
    } catch {
      showToast('Photo upload fail hui.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-3 pb-24 sm:px-4">
      {/* Sticky tab bar directly under the top header */}
      <div className="sticky top-0 z-30 -mx-3 bg-[#f2f5f1]/90 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4 dark:bg-[#0b1410]/90">
        {/* Auth buttons + lang toggle yahin — scrollable tab row se bahar. */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="truncate text-sm font-extrabold text-emerald-900 dark:text-emerald-200">PanTrade <span className="text-amber-600">B2B</span></span>
          <span className="flex shrink-0 items-center gap-1.5"><AuthButtons /><LangToggle /></span>
        </div>
        <TopTabBar />
      </div>
      <h1 className="pt-3 text-xl font-extrabold text-emerald-900 dark:text-emerald-200">Owner Admin Panel</h1>
      <p className="mt-0.5 text-xs font-semibold text-slate-500">
        Aaj ke orders: {orders.filter((o) => new Date(o.createdAt).toDateString() === new Date().toDateString()).length} · Aaj ki sale: {inr(todayTotal)} · Retailers: {retailers.length} · Blocked: {blockedCount}
        {demoMode && ' · DEMO MODE'}
      </p>
      <p className="mt-1 rounded-xl bg-amber-50 p-2 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
        Note: Default rates indicative hain — owner kabhi bhi Rate & Stock tab se kisi bhi product ka rate/stock edit kar sakta hai.
      </p>

      {/* Owner private analytics — Admin only, never shown to retailers */}
      <div className="mt-3 rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4 dark:bg-emerald-900/20">
        <p className="text-sm font-extrabold text-emerald-900 dark:text-emerald-100">Owner Analytics — Aaj (sirf owner ko dikhta hai)</p>
        <div className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><p className="text-xs text-slate-500">Aaj ke orders</p><b className="text-base">{todayStats.orders}</b></div>
          <div><p className="text-xs text-slate-500">Aaj ki Sale (Total Payable)</p><b className="text-base">{inr(todayStats.sale)}</b></div>
          <div><p className="text-xs text-slate-500">Purchase Cost (kharid)</p><b className="text-base">{inr(todayStats.purchaseCost)}</b></div>
          <div><p className="text-xs text-slate-500">Owner Net Profit</p><b className="text-base text-emerald-700 dark:text-emerald-300">{inr(todayStats.ownerProfit)}</b></div>
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          Owner Net Profit = Total Wholesale − Purchase Cost (aaj ke orders par).
          {todayStats.partial && ' Kuch items ka purchaseCost set nahi hai — profit us hisse ke bina ginna gaya hai, isliye ye kam dikh sakta hai.'}
        </p>
      </div>
      {(tab === 'rates' || tab === 'products') && (
        <input value={adminQuery} onChange={(e) => setAdminQuery(e.target.value)} placeholder="Product, HSN ya category khojein…" className="mt-3 w-full rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm dark:border-white/10 dark:bg-[#14211a] dark:text-white" />
      )}

      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
        {[
          ['trip', 'Aaj ki Trip'],
          ['orders', 'Order Queue'],
          ['stock', 'Stock & Picking'],
          ['rates', 'Rate & Stock'],
          ['products', 'Product Manager'],
          ['import', 'Bulk Import'],
          ['retailers', `Retailers (${retailers.length})`],
        ].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold ${tab === id ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 dark:bg-[#14211a] dark:text-slate-300'}`}>
            {label}
          </button>
        ))}
      </div>

      {/* --- Aaj ki Trip: aaj ke khule orders, area-wise — owner ki delivery checklist --- */}
      {tab === 'trip' && (
        <div className="mt-4 space-y-3">
          <div className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4 dark:bg-emerald-900/20">
            <p className="flex items-center gap-2 text-base font-extrabold text-emerald-900 dark:text-emerald-100"><Truck size={18} /> Aaj ki Trip</p>
            <p className="mt-1 text-sm font-bold text-slate-700 dark:text-slate-200">
              {tripDeliveredCount + tripOpen.length === 0
                ? 'Aaj koi delivery nahi hai.'
                : `${tripDeliveredCount}/${tripDeliveredCount + tripOpen.length} delivered`}
            </p>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              Aaj collect karna hai: <b className="text-emerald-700 dark:text-emerald-300">{inr(tripCollect)}</b>
              {tripCollect === 0 && tripOpen.length > 0 ? ' (saare khule orders ki payment mil gayi hai)' : ''}
            </p>
            {tripOlderOpenCount > 0 && (
              <p className="mt-1 text-xs font-semibold text-amber-800 dark:text-amber-200">
                Note: Pichle din ke {tripOlderOpenCount} khule orders bhi hain — wo Order Queue tab mein dikhenge.
              </p>
            )}
          </div>
          {tripOpen.length === 0 ? (
            <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 dark:bg-[#14211a]">
              {tripDeliveredCount > 0 ? 'Aaj ki saari deliveries ho gayi.' : 'Aaj koi delivery nahi hai.'}
            </p>
          ) : (
            tripGroups.map((g) => (
              <div key={g.area} className="space-y-3">
                <div className="flex items-center justify-between rounded-2xl bg-emerald-700 px-4 py-2.5 text-white">
                  <span className="flex items-center gap-1.5 text-sm font-extrabold"><MapPin size={15} /> {g.area}</span>
                  <span className="text-xs font-bold">{g.orders.length} orders · {g.totalItems} items</span>
                </div>
                {g.orders.map((o) => (
                  <TripOrderCard key={o.id} o={o} products={products} mapsHrefFor={mapsHrefFor} onDelivered={(order) => setStatusTarget({ order, action: 'Delivered' })} />
                ))}
              </div>
            ))
          )}
        </div>
      )}

      {/* --- Live Order Queue --- */}
      {tab === 'orders' && (
        <div className="mt-4 space-y-3">
          {orders.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 dark:bg-[#14211a]">Abhi tak koi order nahi aaya.</p>}
          {/* Delivery Batching: open orders area ke hisab se grouped hain —
              ek hi trip mein ek area ke saare orders. */}
          {areaGroups.map((g) => (
            <div key={g.area} className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl bg-emerald-700 px-4 py-2.5 text-white">
                <span className="flex items-center gap-1.5 text-sm font-extrabold"><MapPin size={15} /> {g.area}</span>
                <span className="text-xs font-bold">{g.orders.length} orders · {g.totalItems} items</span>
              </div>
              {g.orders.map((o) => (
                <AdminOrderCard key={o.id} o={o} products={products} mapsHrefFor={mapsHrefFor} statusUpdateText={statusUpdateText} markPaymentReceived={markPaymentReceived} showToast={showToast} onStatus={(order, action) => setStatusTarget({ order, action })} />
              ))}
            </div>
          ))}
          {closedOrders.length > 0 && (
            <div className="space-y-3 pt-2">
              <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Pehle ke orders (Delivered / Cancelled)</p>
              {closedOrders.map((o) => (
                <AdminOrderCard key={o.id} o={o} products={products} mapsHrefFor={mapsHrefFor} statusUpdateText={statusUpdateText} markPaymentReceived={markPaymentReceived} showToast={showToast} onStatus={(order, action) => setStatusTarget({ order, action })} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* --- Stock & Picking: low-stock alerts + master picking list --- */}
      {tab === 'stock' && (
        <div className="mt-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
            <h2 className="font-extrabold text-slate-900 dark:text-white">Low Stock Alerts (stock ≤ {LOW_STOCK_THRESHOLD})</h2>
            {lowStock.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Koi product low stock mein nahi hai.</p>
            ) : (
              <div className="mt-2 space-y-1">
                {lowStock.map((p) => (
                  <div key={p.id} className="flex justify-between gap-2 text-sm">
                    <span className="font-bold text-slate-900 dark:text-white">{p.name}</span>
                    <span className="shrink-0 font-bold text-red-600">Stock {p.stock} · {inr(p.baseRate)}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-slate-500">Rate &amp; Stock tab se stock turant badha sakte hain.</p>
          </div>
          {/* Smart Reorder: pichle 30 din ki bikri se reorder point.
              Reorder Point = roz ki bikri × 2 din + safety stock (kam se kam 5). */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
            <h2 className="font-extrabold text-slate-900 dark:text-white">Smart Reorder — Reorder Karna Hai</h2>
            <p className="mt-0.5 text-xs text-slate-500">Pichle 30 din ki bikri se ginna gaya hai — sabse pehle wo product jiska stock sabse kam din chalega.</p>
            {reorderInfo.hasHistory ? (
              reorderInfo.reorder.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">Koi product reorder point par nahi hai — stock bikri ke hisab se theek hai.</p>
              ) : (
                <div className="mt-2 space-y-1">
                  {reorderInfo.reorder.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {r.name}
                        {r.daysLeft <= 2 ? (
                          <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-900 dark:text-red-200">Turant</span>
                        ) : r.daysLeft <= 5 ? (
                          <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900 dark:text-amber-200">Jaldi</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Stock {r.stock} · Roz {r.avgDaily.toFixed(1)} · Reorder {r.reorderPoint} · {r.daysLeft < 1 ? '1 din se kam chalega' : `${r.daysLeft.toFixed(1)} din chalega`}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="mt-2">
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">Abhi sale history kam hai - Low Stock dikhaya ja raha hai.</p>
                {lowStock.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">Koi product low stock mein nahi hai.</p>
                ) : (
                  <div className="mt-2 space-y-1">
                    {lowStock.map((p) => (
                      <div key={p.id} className="flex justify-between gap-2 text-sm">
                        <span className="font-bold text-slate-900 dark:text-white">{p.name}</span>
                        <span className="shrink-0 font-bold text-red-600">Stock {p.stock} · {inr(p.baseRate)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
            <h2 className="font-extrabold text-slate-900 dark:text-white">Master Picking List — {openOrdersCount} open orders</h2>
            {pickingList.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">Koi open order nahi hai — picking list khaali hai.</p>
            ) : (
              <div className="mt-2 space-y-1">
                {pickingList.map((row) => {
                  const sku = products.find((p) => p.id === row.skuId)
                  return (
                    <div key={row.skuId} className="flex justify-between gap-2 text-sm">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {sku ? sku.name : row.skuId}{' '}
                        <span className="font-normal text-slate-500">({row.orderIds.join(', ')})</span>
                      </span>
                      <b className="shrink-0 text-emerald-700 dark:text-emerald-300">× {row.qty}</b>
                    </div>
                  )
                })}
              </div>
            )}
            <p className="mt-2 text-xs text-slate-500">Sirf open orders (Placed / Packed / Out for Delivery) ginne gaye hain — Cancelled aur Delivered nahi.</p>
          </div>
        </div>
      )}

      {/* --- Daily Rate & Stock Manager --- */}
      {tab === 'rates' && (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#14211a]">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-slate-500 dark:border-white/10">
                <th className="p-3">Product</th><th className="p-3">Base Rate</th><th className="p-3">Bulk Rate</th><th className="p-3">RSP/MRP</th><th className="p-3">Stock</th><th className="p-3">Purchase Cost*</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => (
                <tr key={p.id} className="border-b last:border-0 dark:border-white/5">
                  <td className="p-3 font-bold text-slate-900 dark:text-white">{p.name}<br /><span className="text-xs font-normal text-slate-500">HSN {p.hsn}</span></td>
                  {['baseRate', 'bulkRate', 'rspMrp', 'stock', 'purchaseCost'].map((field) => (
                    <td key={field} className="p-2">
                      <input
                        type="number"
                        defaultValue={field === 'purchaseCost' ? (costs?.[p.id] ?? '') : p[field]}
                        onBlur={(e) => {
                          const v = Number(e.target.value)
                          const current = field === 'purchaseCost' ? (costs?.[p.id] ?? 0) : p[field]
                          if (!Number.isNaN(v) && v !== current) {
                            updateProduct(p.id, { [field]: v })
                            showToast(`${p.name} — ${field} update ho gaya.`)
                          }
                        }}
                        className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="p-3 text-xs text-slate-500">{filteredProducts.length} products dikh rahe hain (kul {products.length}). Field se bahar click karte hi rate turant retailer app mein reflect ho jata hai. *Purchase Cost sirf owner ko dikhta hai — retailer app mein kabhi nahi dikhega.</p>
        </div>
      )}

      {/* --- Product Manager --- */}
      {tab === 'products' && (
        <div className="mt-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
            <h2 className="font-extrabold text-slate-900 dark:text-white">{editingId ? 'Product Edit Karein' : 'Naya Product Add Karein'}</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Product naam" className="col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white" />
              <input value={form.pack} onChange={(e) => setForm({ ...form, pack: e.target.value })} placeholder="Pack (e.g. Jar 60 Pouches)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white" />
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, catLabel: e.target.selectedOptions[0].text })} className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white">
                <option value="CIGARETTES">Cigarettes</option>
                <option value="PAAN_MASALA">Paan Masala</option>
                <option value="ZARDA">Zarda & Khaini</option>
                <option value="BETEL_RAW">Paan Patta & Supari</option>
                <option value="ACCESSORIES">Accessories</option>
              </select>
              <input value={form.hsn} onChange={(e) => setForm({ ...form, hsn: e.target.value })} placeholder="HSN" className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white" />
              <input value={form.packUnit} onChange={(e) => setForm({ ...form, packUnit: e.target.value })} placeholder="Unit (Jar/Box/Pack)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white" />
              {[['rspMrp', 'RSP/MRP ₹'], ['baseRate', 'Base Rate ₹'], ['bulkThreshold', 'Bulk Qty'], ['bulkRate', 'Bulk Rate ₹'], ['stock', 'Stock'], ['purchaseCost', 'Purchase Cost ₹ (Owner only)']].map(([f, label]) => (
                <input key={f} type="number" value={form[f]} onChange={(e) => setForm({ ...form, [f]: e.target.value })} placeholder={label} className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-white/20 dark:bg-white/5 dark:text-white" />
              ))}
              <label className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-white/20">
                <input type="checkbox" checked={form.isTobacco} onChange={(e) => setForm({ ...form, isTobacco: e.target.checked })} className="h-4 w-4 accent-emerald-700" />
                Tobacco SKU
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 dark:border-white/20 dark:text-slate-300">
                <ImagePlus size={17} /> {uploading ? 'Upload ho raha hai…' : form.imageUrl ? 'Photo badlein' : 'Photo upload karein'}
                <input type="file" accept="image/*" className="hidden" onChange={onPhoto} />
              </label>
            </div>
            <div className="mt-3 flex gap-2">
              <button onClick={saveProduct} className="flex items-center gap-1 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">
                <Plus size={16} /> {editingId ? 'Save Karein' : 'Product Add Karein'}
              </button>
              {editingId && <button onClick={() => { setForm(EMPTY_PRODUCT); setEditingId(null) }} className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 dark:bg-white/10 dark:text-white">Cancel</button>}
            </div>
          </div>

          <div className="space-y-2">
            {filteredProducts.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#14211a]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{p.name}</p>
                  <p className="text-xs text-slate-500">{inr(p.baseRate)} · Stock {p.stock} · HSN {p.hsn}{p.isTobacco ? ' · Tobacco' : ''}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button onClick={() => { setForm({ ...p, purchaseCost: costs?.[p.id] ?? '' }); setEditingId(p.id) }} className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 dark:bg-white/10 dark:text-white">Edit</button>
                  <button onClick={() => setDeleteTarget(p)} className="flex items-center gap-1 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-600 dark:bg-red-900/30">
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- Bulk Product Import --- */}
      {tab === 'import' && (
        <div className="mt-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
            <h2 className="font-extrabold text-slate-900 dark:text-white">Bulk Product Import</h2>
            <p className="mt-1 text-sm text-slate-500">
              20–30 asli products ek saath upload karein — CSV ya JSON. Pehle template download karein,
              usme apne products aur rates bharein, phir file upload karein ya text paste karein.
              <strong> Default: add/update by id</strong> — purane products tabhi badlenge jab import mein
              unki id ho; kuch delete nahi hota.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => downloadTemplate('csv')} className="flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                <FileDown size={14} /> CSV Template ({products.length} products)
              </button>
              <button onClick={() => downloadTemplate('json')} className="flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                <FileDown size={14} /> JSON Template ({products.length} products)
              </button>
              <label className="flex cursor-pointer items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 dark:bg-white/10 dark:text-white">
                <Upload size={14} /> CSV / JSON File Upload
                <input
                  type="file" accept=".csv,.json,text/csv,application/json" className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    const reader = new FileReader()
                    reader.onload = () => setImportText(String(reader.result || ''))
                    reader.readAsText(file)
                  }}
                />
              </label>
            </div>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={"CSV ya JSON yahan paste karein…\n\nExample CSV header:\nid,name,pack,category,catLabel,isTobacco,hsn,packUnit,moq,step,rspMrp,baseRate,bulkThreshold,bulkRate,stock"}
              rows={8}
              className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs dark:border-white/20 dark:bg-white/5 dark:text-white"
            />
            {importError && <p className="mt-2 text-sm font-semibold text-red-600">{importError}</p>}
            <button onClick={runImportPreview} className="mt-3 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">
              Preview Dekhein
            </button>
          </div>

          {importResults && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#14211a]">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-slate-500 dark:border-white/10">
                    <th className="p-3">Row</th><th className="p-3">Product</th><th className="p-3">Rate / Stock</th><th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {importResults.map((r) => (
                    <tr key={r.rowNo} className="border-b last:border-0 dark:border-white/5">
                      <td className="p-3 font-bold">{r.rowNo}</td>
                      <td className="p-3 font-bold text-slate-900 dark:text-white">
                        {r.product ? r.product.name : `Row ${r.rowNo}`}
                        <br /><span className="text-xs font-normal text-slate-500">{r.product ? `HSN ${r.product.hsn} · ${r.product.category}` : ''}</span>
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">
                        {r.product ? `${inr(r.product.baseRate)} · Stock ${r.product.stock}` : '—'}
                      </td>
                      <td className="p-3">
                        {r.errors
                          ? <span className="text-xs font-semibold text-red-600">{r.errors.join(' · ')}</span>
                          : <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">Sahi — import hoga</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center gap-2 p-3">
                <button
                  onClick={confirmImport} disabled={importing}
                  className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {importing ? 'Import ho raha hai…' : `Confirm Import (${importResults.filter((r) => r.product).length} sahi / ${importResults.length} total)`}
                </button>
                <p className="text-xs text-slate-500">Galat rows skip ho jayengi — sirf sahi rows import hongi.</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* --- Retailers list --- */}
      {tab === 'retailers' && (
        <div className="mt-4 space-y-3">
          {retailers.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-sm text-slate-500 dark:bg-[#14211a]">Koi retailer register nahi hua.</p>}
          {retailers.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#14211a]">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{r.shopName}{r.blocked ? ' · Blocked' : ''}</p>
                <p className="text-xs text-slate-500">+91 {r.phone}{r.tradeId ? ` · Trade ID ${r.tradeId}` : ''}</p>
                <p className="mt-0.5 text-xs font-semibold text-slate-500">
                  18+: {r.declared18 ? 'Yes' : 'No'} · 100-yard: {r.declared100Yard ? 'Yes' : 'No'} · Joined: {r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN') : '—'} · Status: {r.blocked ? 'Blocked' : 'Active'}
                </p>
              </div>
              <button
                onClick={async () => { await setRetailerBlocked(r.id, !r.blocked); showToast(r.blocked ? `${r.shopName} unblock ho gaya.` : `${r.shopName} block ho gaya — ab order nahi kar sakta.`) }}
                className={`flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold text-white ${r.blocked ? 'bg-emerald-700' : 'bg-red-600'}`}
              >
                {r.blocked ? <><Check size={14} /> Unblock karein</> : <><Ban size={14} /> Block karein</>}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Delete-product confirm: one accidental tap used to delete a
          product (and its owner cost) with no way back. */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Product delete karein?"
        message={deleteTarget ? `${deleteTarget.name} (${deleteTarget.id}) hamesha ke liye delete ho jayega — catalog aur orders se hat jayega.` : ''}
        confirmLabel="Haan, delete karein"
        danger
        onConfirm={async () => {
          const target = deleteTarget
          setDeleteTarget(null)
          if (!target) return
          await deleteProduct(target.id)
          showToast('Product delete ho gaya.')
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Status-change confirm (one step at a time, sequence-gated). */}
      <ConfirmDialog
        open={!!statusTarget}
        title="Order status badlein?"
        message={statusTarget ? `${statusTarget.order.id} (${statusTarget.order.shopName}) ko "${ADMIN_ACTION_TO_STATUS[statusTarget.action]}" karein?` : ''}
        confirmLabel={statusTarget?.action || 'Haan'}
        onConfirm={async () => {
          const st = statusTarget
          setStatusTarget(null)
          if (!st) return
          await updateOrderStatus(st.order.id, st.action)
          showToast(`${st.order.id} → ${st.action}`)
        }}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  )
}
