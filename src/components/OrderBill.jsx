// PanTrade B2B — printable / downloadable Order Estimate / Bill (net rates, no tax rows).
// Print fix: the printable bill renders ONLY for the order whose button was
// tapped. Earlier every OrderBill on the page rendered its #print-bill div,
// so printing one order printed every order's bill (and duplicate ids).
import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import { inr } from '../lib/money'

export default function OrderBill({ order, products }) {
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    if (!printing) return undefined
    const t = setTimeout(() => window.print(), 60)
    const done = () => setPrinting(false)
    window.addEventListener('afterprint', done)
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done) }
  }, [printing])
  const subtotal = order.items.reduce((s, it) => s + (it.total || 0), 0)
  return (
    <div>
      <button onClick={() => setPrinting(true)} className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
        <Printer size={14} /> Bill Print / PDF
      </button>
      {printing && (
      <div id="print-bill" className="mt-3 hidden rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 print:block">
        <h2 className="text-xl font-extrabold">PanTrade B2B — Order Estimate / Bill</h2>
        <p className="text-sm text-slate-500">Order {order.id} · {new Date(order.createdAt).toLocaleString('en-IN')}</p>
        <p className="mt-1 text-sm">Dukaan: {order.shopName} · {order.phone} · Payment: {order.payMode}</p>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b text-left"><th className="py-1">Item</th><th>Qty</th><th>Rate</th><th>Total</th></tr>
          </thead>
          <tbody>
            {order.items.map((it) => {
              const sku = products.find((p) => p.id === it.skuId)
              return (
                <tr key={it.skuId} className="border-b">
                  <td className="py-1">{sku ? sku.name : it.skuId}<br /><span className="text-xs text-slate-500">HSN {sku?.hsn}</span></td>
                  <td>{it.qty}</td><td>{inr(it.rate)}</td><td>{inr(it.total)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><b>{inr(subtotal)}</b></div>
          <div className="flex justify-between"><span>Delivery</span><b>{order.deliveryFee === 0 ? 'FREE' : inr(order.deliveryFee)}</b></div>
          <div className="flex justify-between border-t pt-2 text-base"><span className="font-bold">Total Payable</span><b>{inr(order.grandTotal)}</b></div>
        </div>
        <p className="mt-4 text-xs text-slate-500">Net wholesale rates. B2B trade only, 18+. Tobacco products sirf logged-in 18+ retailers ke liye hain.</p>
      </div>
      )}
    </div>
  )
}
