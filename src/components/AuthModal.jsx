// PanTrade B2B — Phone OTP login (+91) + 18+ & 100-yard declaration.
// Demo Mode: OTP is 123456 and is shown clearly in the UI.
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ShieldCheck, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { DEMO_MODE } from '../lib/firebase'

export default function AuthModal({ open, onClose }) {
  const { requestOtp, verifyOtp, showToast } = useStore()
  const [phone, setPhone] = useState('')
  const [shopName, setShopName] = useState('')
  const [tradeId, setTradeId] = useState('')
  const [declared18, setDeclared18] = useState(false)
  const [declared100Yard, setDeclared100Yard] = useState(false)
  const [step, setStep] = useState('phone')
  const [otp, setOtp] = useState('')
  const [fallbackOtp, setFallbackOtp] = useState(false)
  const [confirmation, setConfirmation] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const sendOtp = async () => {
    setError('')
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError('Sahi 10-digit mobile number daalein (6 se 9 se shuru).')
      return
    }
    if (!declared18 || !declared100Yard) {
      setError('Dono declarations tick karna zaroori hai (18+ aur school se 100-yard doori).')
      return
    }
    setBusy(true)
    try {
      const res = await requestOtp(phone)
      setConfirmation(res.confirmation || null)
      setFallbackOtp(res.fallback === true)
      setStep('otp')
      if (res.demo && res.fallback) showToast('Firebase SMS band hai (free plan) — Demo OTP 123456 se login karein.')
      else if (res.demo) showToast(`Demo Mode — OTP: ${res.code}`)
    } catch (e) {
      setError(e.message || 'OTP bhejne mein dikkat aayi.')
    } finally {
      setBusy(false)
    }
  }

  const doVerify = async () => {
    setError('')
    if (otp.length !== 6) {
      setError('6-digit OTP daalein.')
      return
    }
    setBusy(true)
    try {
      await verifyOtp(phone, otp, confirmation, { shopName, tradeId, declared18, declared100Yard })
      showToast('Login ho gaya. Welcome!')
      onClose()
    } catch (e) {
      setError(e.message || 'OTP galat hai.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#14211a]"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            <button onClick={onClose} aria-label="Band karein" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white">
              <X size={18} />
            </button>
            <div className="flex items-center gap-2">
              <ShieldCheck className="text-emerald-700 dark:text-emerald-300" size={24} />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Retailer Login</h2>
            </div>
            {DEMO_MODE && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                Demo Mode — koi asli Firebase project nahi joda. OTP <b>123456</b> hai.
              </p>
            )}
            {step === 'phone' ? (
              <div className="mt-4 space-y-3">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">Mobile Number</label>
                <div className="flex items-stretch overflow-hidden rounded-xl border border-slate-300 dark:border-white/20 dark:bg-white/5 focus-within:border-emerald-600">
                  <span className="flex items-center bg-slate-100 px-3 text-base font-bold text-slate-700 dark:bg-white/10 dark:text-white">+91</span>
                  <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder="9876543210" aria-label="10-digit mobile number" className="w-full px-3 py-3 text-base outline-none dark:bg-transparent dark:text-white" />
                </div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">10-digit mobile number, e.g. 9876543210</p>
                <input value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Dukaan ka naam" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-base dark:border-white/20 dark:bg-white/5 dark:text-white" />
                <input value={tradeId} onChange={(e) => setTradeId(e.target.value.slice(0, 30))} placeholder="Trade ID (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-base dark:border-white/20 dark:bg-white/5 dark:text-white" />
                <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={declared18} onChange={(e) => setDeclared18(e.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" />
                  Main 18 saal ya usse zyada ka hoon.
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={declared100Yard} onChange={(e) => setDeclared100Yard(e.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" />
                  Meri dukaan kisi school ke 100-yard ke andar nahi hai (COTPA).
                </label>
                {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                <button onClick={sendOtp} disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {busy ? 'Bhej rahe hain…' : 'OTP Bhejein'}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">+91 {phone} par OTP bheja gaya hai.</p>
                {fallbackOtp && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                    Firebase SMS free plan par band hai, isliye Demo OTP <b>123456</b> daalein — login hote hi catalog aur orders Live Mode (Firestore) par chalenge.
                  </p>
                )}
                <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="6-digit OTP" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-center text-xl font-extrabold tracking-[0.4em] dark:border-white/20 dark:bg-white/5 dark:text-white" />
                {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                <button onClick={doVerify} disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {busy ? 'Check kar rahe hain…' : 'Verify & Login'}
                </button>
                <button onClick={() => setStep('phone')} className="w-full py-1 text-xs font-semibold text-slate-500">Number badalna hai?</button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
