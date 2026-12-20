// PanTrade B2B — Delivery Batching: order ka area nikaalna.
// Ek hi jagah likha hai taaki Admin Orders tab (grouping) aur aage koi bhi
// feature (jaise route plan) ise dobara use kar sake.
// Area delivery address + landmark se keyword match karke nikalta hai
// (case-insensitive). "varanasi" sirf tab jab upar wala koi keyword na mile.
const AREA_KEYWORDS = [
  ['khojwan', 'Khojwan'],
  ['bhelupur', 'Bhelupur'],
  ['ramnagar', 'Ramnagar'],
  ['durgakund', 'Durgakund'],
  ['lanka', 'Lanka'],
  ['sigra', 'Sigra'],
  ['cantt', 'Cantt'],
  ['cantonment', 'Cantt'],
]

export function areaOf(delivery) {
  const text = [delivery?.address, delivery?.landmark].filter(Boolean).join(' ').toLowerCase()
  for (const [kw, area] of AREA_KEYWORDS) {
    if (text.includes(kw)) return area
  }
  if (text.includes('varanasi')) return 'Varanasi'
  return 'Other Area'
}

// Open orders ko area ke hisab se group karta hai — ek hi trip mein ek
// area ke saare orders. Groups sabse zyada orders wale area se sort hote
// hain. Sirf display grouping hai — order status flow same rehta hai.
export function groupOrdersByArea(orders) {
  const groups = new Map()
  orders.forEach((o) => {
    const area = areaOf(o.delivery)
    if (!groups.has(area)) groups.set(area, { area, orders: [], totalItems: 0 })
    const g = groups.get(area)
    g.orders.push(o)
    g.totalItems += (o.items || []).reduce((s, it) => s + (it.qty || 0), 0)
  })
  return [...groups.values()].sort((a, b) => b.orders.length - a.orders.length)
}
