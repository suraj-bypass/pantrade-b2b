// PanTrade B2B — Orders & Khata: live status tracker, Repeat Order, Order Bill.
// 10-minute self-cancel: retailer can cancel only while status is Placed and
// less than 10 minutes have passed since placing. Cash/UPI only.
import { useEffect, useState } from 'react'
import { CheckCircle2, Package, RotateCcw, Truck, XCircle } from 'lucide-react'
import { useStore } from '../lib/store'
import { AuthButtons, LangToggle, TopTabBar } from '../App'
import { ORDER_STATUSES } from '../lib/seed'
import { inr } from '../lib/money'
import { t } from '../lib/i18n'
import OrderBill from '../components/OrderBill'
import ConfirmDialog from '../components/ConfirmDialog'

const STATUS_ICON = {
  Placed: Package,
  Packed: Package,
  'Out for Delivery': Truck,
  Delivered: CheckCircle2,
  Cancelled: XCircle,
}

const STATUS_LABEL = {
  Placed: 'statusPlaced',
  Packed: 'statusPacked',
  'Out for Delivery': 'statusOut',
  Delivered: 'statusDelivered',
  Cancelled: 'cancelled',
}

export default function OrdersPage() {
  const { orders, products, session, repeatOrder, cancelOrder, showToast, lang } = useStore()
  // In-app confirm (not window.confirm): native dialogs are suppressed in
  // some in-app browsers, so the cancel tap did nothing at all — no dialog,
  // no toast, no status change. This modal always renders.
  const [cancelTarget, setCancelTarget] = useState(null)
  const mine = session ? orders.filter((o) => o.phone === session.phone) : orders
  // Re-render every 30s so the 10-minute cancel window disappears on time.
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(id)
  }, [])
  const canCancel = (order) => order.status === 'Placed' && now - order.createdAt < 10 * 60 * 1000

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl px-3 pb-24 sm:px-4">
      {/* Sticky tab bar directly under the top header */}
      <div className="sticky top-0 z-30 -mx-3 bg-[#f2f5f1]/90 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4 dark:bg-[#0b1410]/90">
        {/* Auth buttons + lang toggle yahin — scrollable tab row se bahar. */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="truncate text-sm font-extrabold text-emerald-900 dark:text-emerald-200">PanTrade <span className="text-amber-600">B2B</span></span>
          <span className="flex shrink-0 items-center gap-1.5"><AuthButtons /><LangToggle /></span>
        </div>
        <TopTabBar />
      </div>
      <h1 className="pt-3 text-xl font-extrabold text-emerald-900 dark:text-emerald-200">{t(lang, 'ordersTitle')}</h1>
      <p className="mt-0.5 text-xs font-semibold text-slate-500">
        {session ? `${session.shopName} ke orders` : 'Login karein to apne orders dekhein (Demo Mode mein saare orders dikhte hain).'}
      </p>
      {mine.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white p-6 text-center text-sm text-slate-500 dark:bg-[#14211a]">
          Abhi tak koi order nahi hai. Catalog se pehla order place karein.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {mine.map((order) => {
            const idx = ORDER_STATUSES.indexOf(order.status)
            const Icon = STATUS_ICON[order.status] || Package
            return (
              <article key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-[#14211a]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-slate-900 dark:text-white">{order.id}</p>
                    <p className="text-xs text-slate-500">{new Date(order.createdAt).toLocaleString('en-IN')} · {order.payMode}</p>
                  </div>
                  <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${order.status === 'Cancelled' ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'}`}>
                    <Icon size={13} /> {t(lang, STATUS_LABEL[order.status] || 'statusPlaced')}
                  </span>
                </div>

                {/* Status tracker */}
                <div className="mt-4 flex items-center">
                  {ORDER_STATUSES.map((s, i) => (
                    <div key={s} className="flex flex-1 items-center last:flex-none">
                      <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${i <= idx ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-500 dark:bg-white/10'}`}>
                        {i + 1}
                      </div>
                      {i < ORDER_STATUSES.length - 1 && <div className={`h-1 flex-1 ${i < idx ? 'bg-emerald-700' : 'bg-slate-200 dark:bg-white/10'}`} />}
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-[10px] font-semibold text-slate-500">
                  {ORDER_STATUSES.map((s) => <span key={s} className="flex-1 text-center first:text-left last:text-right">{s}</span>)}
                </div>

                <div className="mt-3 space-y-1 text-sm">
                  {order.items.map((it) => {
                    const sku = products.find((p) => p.id === it.skuId)
                    return (
                      <div key={it.skuId} className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-300">{sku ? sku.name : it.skuId} × {it.qty}</span>
                        <b>{inr(it.total)}</b>
                      </div>
                    )
                  })}
                  <div className="flex justify-between border-t border-slate-200 pt-2 dark:border-white/10">
                    <span className="font-bold">Total Payable</span>
                    <b className="text-emerald-700 dark:text-emerald-300">{inr(order.grandTotal)}</b>
                  </div>
                </div>

                {order.paymentReceived && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 size={13} /> {t(lang, 'paymentReceived')} — {order.paymentMethod || order.payMode}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => repeatOrder(order)} className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                    <RotateCcw size={14} /> {t(lang, 'repeatOrder')}
                  </button>
                  {canCancel(order) && (
                    <button
                      onClick={() => setCancelTarget(order)}
                      className="flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-600 dark:bg-red-900/30"
                    >
                      <XCircle size={14} /> {t(lang, 'cancelOrder')}
                    </button>
                  )}
                  <OrderBill order={order} products={products} />
                </div>
              </article>
            )
          })}
        </div>
      )}
      {/* Single confirm dialog for the whole page (rendered once, not per order). */}
      <ConfirmDialog
        open={!!cancelTarget}
        title={t(lang, 'cancelOrder')}
        message={t(lang, 'cancelConfirm')}
        confirmLabel={t(lang, 'cancelOrder')}
        danger
        onConfirm={async () => {
          const target = cancelTarget
          setCancelTarget(null)
          if (!target) return
          const ok = await cancelOrder(target.id)
          showToast(ok ? 'Order cancel ho gaya.' : 'Cancel nahi ho paya — 10 minute beet gaye ya status badal gaya.')
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  )
}
