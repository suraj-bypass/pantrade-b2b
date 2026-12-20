// PanTrade B2B — pricing (net wholesale rates only).
// Total Payable = Sum of (Unit Rate x Qty). No delivery fee, no minimum
// order — single packet (1 unit) se bhi order hota hai.
// Unit rate is baseRate, or bulkRate once qty reaches bulkThreshold.
export const inr = (n) =>
  '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN')

export function unitRate(sku, qty) {
  return qty >= sku.bulkThreshold ? sku.bulkRate : sku.baseRate
}

export function lineTotals(sku, qty) {
  const rate = unitRate(sku, qty)
  const total = rate * qty
  return { rate, total, subtotal: total }
}

// --- Smart Cart Nudge: item near its bulk slab? ---
// Near = qty > 0, below bulkThreshold, and within one step (min 5 units) of it.
// Shows rate savings only (no profit): bulk rate vs base rate on the target qty.
// Returns { add, targetQty, saving } or null. add is a whole number of steps.
export function bulkNudge(sku, qty) {
  if (!sku || !qty || qty >= sku.bulkThreshold) return null
  const needed = sku.bulkThreshold - qty
  if (needed > Math.max(sku.step, 5)) return null
  const add = Math.ceil(needed / sku.step) * sku.step
  const targetQty = qty + add
  if (targetQty > sku.stock) return null
  const saving = (sku.baseRate - sku.bulkRate) * targetQty
  if (saving <= 0) return null
  return { add, targetQty, saving }
}

// --- Owner private profit (Admin only — NEVER render in the retailer app) ---
// Owner Net Profit = Total Wholesale (what retailers paid) - Purchase Cost.
// Purchase costs live in the admin-only `costs` map (skuId -> cost), kept
// OUT of the public products collection in Live Mode (see store.jsx). The
// sku.purchaseCost fallback only covers Demo/legacy data where the cost
// still rides on the local seed product. Items whose SKU has no cost (>0)
// are excluded from the cost side and flagged via partial:true so the owner
// knows the figure is a lower bound.
export function ownerProfit(orders, products, { todayOnly = false, costs = null } = {}) {
  const today = new Date().toDateString()
  let sale = 0
  let wholesale = 0
  let purchaseCost = 0
  let partial = false
  let count = 0
  for (const o of orders || []) {
    if (todayOnly && new Date(o.createdAt).toDateString() !== today) continue
    count++
    for (const it of o.items || []) {
      const sku = products.find((p) => p.id === it.skuId)
      wholesale += it.total || 0
      const cost = costs?.[it.skuId] ?? sku?.purchaseCost
      if (typeof cost === 'number' && cost > 0) purchaseCost += cost * it.qty
      else partial = true
    }
  }
  // Sale = sirf products ka yog (koi delivery fee nahi — grandTotal bhi
  // products-only hai, par purane orders ke grandTotal mein fee ho sakti hai).
  sale = wholesale
  return { sale, wholesale, purchaseCost, ownerProfit: wholesale - purchaseCost, orders: count, partial }
}

export function cartTotals(products, cart) {
  let subtotal = 0
  let count = 0
  for (const [id, qty] of Object.entries(cart)) {
    const sku = products.find((p) => p.id === id)
    if (!sku || !qty) continue
    const t = lineTotals(sku, qty)
    subtotal += t.total
    count += qty
  }
  return { subtotal, total: subtotal, count }
}

export function buildOrderMessage(order, products) {
  const lines = order.items.map((it) => {
    const sku = products.find((p) => p.id === it.skuId)
    const name = sku ? sku.name : it.skuId
    return `• ${name} x ${it.qty} @ ${inr(it.rate)} — ${inr(it.total)}`
  })
  const d = order.delivery || {}
  const deliveryLines = (d.address || d.mapsUrl)
    ? [
        '',
        'Delivery Address:',
        d.address || '',
        ...(d.landmark ? [`Landmark: ${d.landmark}`] : []),
        ...(d.altPhone ? [`Alternate No: ${d.altPhone}`] : []),
        ...(d.email ? [`Email: ${d.email}`] : []),
        ...(d.note ? [`Note: ${d.note}`] : []),
        ...(d.mapsUrl ? [`Location: ${d.mapsUrl}`] : []),
      ]
    : []
  return [
    `PanTrade B2B — Naya Order ${order.id}`,
    `Dukaan: ${order.shopName || order.phone}`,
    `Payment: ${order.payMode}`,
    '',
    ...lines,
    ...deliveryLines,
    '',
    `Total Payable: ${inr(order.grandTotal)}`,
  ].join('\n')
}
