// PanTrade B2B — retailer password auth (app-level, Firebase password system nahi).
// Passwords kabhi plaintext mein nahi rakhe jate — na localStorage mein, na
// Firestore mein, na logs/WhatsApp mein. Sirf SHA-256 hash rakha jata hai:
//   hash = SHA-256(phone + ':' + password)   (phone 10-digit normalized)
// Live Mode mein hash retailer doc ke `passwordHash` field mein jata hai
// (firestore.rules: owner apni doc mein passwordHash update kar sakta hai —
// ye tobaccoEligible/isAdmin/blocked wali rok wali list mein nahi hai).
// Demo Mode mein hash localStorage mein save hui retailer record mein rehta hai.
// Firebase Auth session is flow mein use nahi hota (SMS/Blaze band hai) —
// password check sirf is hash se hota hai; Forgot flow OTP (123456) se verify hota hai.
export function normalizePhone(value) {
  let d = String(value || '').replace(/\D/g, '')
  // +91 country code ya 0 trunk prefix hatao, phir 10 digit rakho.
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d.slice(0, 10)
}

export function isValidPhone(phone) {
  return /^[6-9]\d{9}$/.test(String(phone || ''))
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim())
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text || '')))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// Phone-specific hash: do accounts (phone ya email se login) ka hash ek hi rehta hai.
export function hashPassword(phone, password) {
  return sha256Hex(`${normalizePhone(phone)}:${String(password || '')}`)
}

// Retailer dhoondho: 10-digit number ho to phone se, email ho to email se.
export function findRetailer(retailers, identifier) {
  const raw = String(identifier || '').trim()
  if (!raw) return null
  const list = Array.isArray(retailers) ? retailers : []
  if (/^\d{10}$/.test(raw)) return list.find((r) => r?.phone === raw) || null
  if (raw.includes('@')) {
    const email = raw.toLowerCase()
    return list.find((r) => String(r?.email || '').trim().toLowerCase() === email) || null
  }
  return list.find((r) => r?.phone === normalizePhone(raw)) || null
}
