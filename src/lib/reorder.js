// PanTrade B2B — Smart Reorder Algorithm (Admin only).
// Har SKU ke liye pichle 30 din ke orders (Cancelled ko chhod kar) se roz ki
// average bikri nikalta hai, phir:
//   avgDaily     = (pichle 30 din mein bechi gayi qty) / 30
//   safety stock = max(5, avgDaily)
//   reorderPoint = ceil(avgDaily * 2 + safety stock)   [2 din lead time]
//   daysLeft     = stock / max(avgDaily, 0.1)
// "Reorder Karna Hai" = stock <= reorderPoint, urgency ke hisab se sort
// (sabse pehle wo jinka stock sabse kam din chalega).
export const REORDER_WINDOW_DAYS = 30
export const REORDER_LEAD_DAYS = 2

export function computeReorderList(products, orders, now = Date.now()) {
  const since = now - REORDER_WINDOW_DAYS * 24 * 60 * 60 * 1000
  const sold = {}
  orders.forEach((o) => {
    if (o.status === 'Cancelled') return
    if ((o.createdAt || 0) < since) return
    ;(o.items || []).forEach((it) => {
      sold[it.skuId] = (sold[it.skuId] || 0) + (it.qty || 0)
    })
  })
  const rows = products.map((p) => {
    const avgDaily = (sold[p.id] || 0) / REORDER_WINDOW_DAYS
    const safety = Math.max(5, avgDaily)
    const reorderPoint = Math.ceil(avgDaily * REORDER_LEAD_DAYS + safety)
    const stock = p.stock ?? 0
    const daysLeft = stock / Math.max(avgDaily, 0.1)
    return { ...p, avgDaily, reorderPoint, daysLeft, needsReorder: stock <= reorderPoint }
  })
  const hasHistory = rows.some((r) => r.avgDaily > 0)
  const reorder = rows.filter((r) => r.needsReorder).sort((a, b) => a.daysLeft - b.daysLeft)
  return { rows, reorder, hasHistory }
}
