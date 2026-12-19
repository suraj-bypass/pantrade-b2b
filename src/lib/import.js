// PanTrade B2B — Bulk Product Import (Admin).
// Pure functions (no React/Firebase) so they can be unit-tested with Node.
// Formats: CSV (header row) or JSON array. Fields:
// id, name, category, catLabel, isTobacco, hsn, packUnit, moq, step,
// rspMrp, baseRate, bulkThreshold, bulkRate, stock
// (Extra columns in an old file are ignored.)
// pack is the human pack label (e.g. "Jar 60 Pouches"); imageUrl optional.
import { CATEGORIES, SEED_PRODUCTS } from './seed.js'

export const IMPORT_FIELDS = [
  'id', 'name', 'pack', 'category', 'catLabel', 'isTobacco', 'hsn', 'packUnit',
  'moq', 'step', 'rspMrp', 'baseRate', 'bulkThreshold', 'bulkRate',
  'stock', 'imageUrl', 'purchaseCost',
]

const VALID_CATEGORIES = CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => c.id)

function csvEscape(v) {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function buildCsvTemplate(products = SEED_PRODUCTS) {
  // purchaseCost is NEVER in a downloadable template: the file can be
  // forwarded, and owner costs must stay in the admin-only store.
  const rows = products.map((p) => IMPORT_FIELDS.map((f) => csvEscape(f === 'purchaseCost' ? '' : p[f])).join(','))
  return [IMPORT_FIELDS.join(','), ...rows].join('\n')
}

export function buildJsonTemplate(products = SEED_PRODUCTS) {
  const slim = products.map((p) => {
    const o = {}
    // purchaseCost is NEVER in a downloadable template (see above).
    IMPORT_FIELDS.forEach((f) => { o[f] = f === 'purchaseCost' ? '' : (p[f] ?? '') })
    return o
  })
  return JSON.stringify(slim, null, 2)
}

// --- CSV parsing (handles quoted fields, embedded commas/quotes) ---
function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++ } else inQuotes = false
      } else cur += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === ',') { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

function parseCsv(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '')
  if (lines.length < 2) return { rows: [], error: 'CSV mein kam se kam header + 1 product row chahiye.' }
  const headers = parseCsvLine(lines[0]).map((h) => h.trim())
  if (!headers.includes('name')) return { rows: [], error: 'CSV header mein "name" column nahi mila.' }
  const rows = lines.slice(1).map((line) => {
    const cells = parseCsvLine(line)
    const row = {}
    headers.forEach((h, i) => { row[h] = cells[i] ?? '' })
    return row
  })
  return { rows }
}

function toBool(v) {
  if (typeof v === 'boolean') return v
  const s = String(v ?? '').trim().toLowerCase()
  return s === 'true' || s === 'yes' || s === '1' || s === 'tobacco'
}

function toNum(v) {
  if (v === '' || v === null || v === undefined) return NaN
  const n = Number(v)
  return Number.isFinite(n) ? n : NaN
}

// Validate + normalise one raw row. Returns { product } or { errors }.
export function validateRow(raw, rowNo) {
  const errors = []
  const name = String(raw.name ?? '').trim()
  if (!name) errors.push('name khaali hai')
  const category = String(raw.category ?? '').trim().toUpperCase()
  if (category && !VALID_CATEGORIES.includes(category)) errors.push(`category galat hai (${category})`)
  const hsn = String(raw.hsn ?? '').trim()
  if (hsn && !/^\d{4,8}$/.test(hsn)) errors.push(`HSN galat hai (${hsn}) — 4–8 digit hona chahiye`)
  // MOQ removed: every SKU is moq 1 / step 1 — imports always default to 1.
  const moq = 1
  const step = 1
  const numFields = ['rspMrp', 'baseRate', 'bulkRate']
  const nums = {}
  numFields.forEach((f) => {
    const n = toNum(raw[f])
    nums[f] = n
    if (Number.isNaN(n) || n < 0) errors.push(`${f} 0 ya zyada hona chahiye`)
  })
  const bulkThreshold = toNum(raw.bulkThreshold)
  if (Number.isNaN(bulkThreshold) || !Number.isInteger(bulkThreshold) || bulkThreshold < 1) errors.push('bulkThreshold 1 ya zyada poora number hona chahiye')
  const stock = toNum(raw.stock)
  if (Number.isNaN(stock) || !Number.isInteger(stock) || stock < 0) errors.push('stock 0 ya zyada poora number hona chahiye')
  // purchaseCost is optional, Admin-only (0 = not set). If given it must be >= 0.
  const purchaseCostRaw = toNum(raw.purchaseCost)
  const purchaseCost = raw.purchaseCost === '' || raw.purchaseCost == null ? 0 : purchaseCostRaw
  if (purchaseCost < 0 || Number.isNaN(purchaseCost)) errors.push('purchaseCost 0 ya zyada hona chahiye')
  if (errors.length) return { rowNo, errors }
  return {
    rowNo,
    product: {
      id: String(raw.id ?? '').trim(),
      name,
      pack: String(raw.pack ?? '').trim(),
      category: category || 'PAAN_MASALA',
      catLabel: String(raw.catLabel ?? '').trim() || name,
      isTobacco: toBool(raw.isTobacco),
      hsn,
      packUnit: String(raw.packUnit ?? '').trim() || 'Pack',
      moq, step,
      rspMrp: nums.rspMrp, baseRate: nums.baseRate, bulkRate: nums.bulkRate,
      bulkThreshold, stock, purchaseCost,
      imageUrl: String(raw.imageUrl ?? '').trim(),
    },
  }
}

// Parse pasted/uploaded text (JSON array or CSV). Returns { results } or { error }.
export function parseImportText(text) {
  const trimmed = String(text ?? '').trim()
  if (!trimmed) return { error: 'Kuch paste ya upload karein — file khaali hai.' }
  let rawRows
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      if (!Array.isArray(parsed)) return { error: 'JSON ek array hona chahiye: [{...}, {...}]' }
      rawRows = parsed
    } catch (e) {
      return { error: `JSON parse nahi hua: ${e.message}` }
    }
  } else {
    const csv = parseCsv(trimmed)
    if (csv.error) return { error: csv.error }
    rawRows = csv.rows
  }
  if (!rawRows.length) return { error: 'Koi product row nahi mili.' }
  return { results: rawRows.map((r, i) => validateRow(r, i + 1)) }
}
