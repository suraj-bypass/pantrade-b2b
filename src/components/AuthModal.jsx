// PanTrade B2B — Retailer auth: Login / Sign Up / Forgot Password (password-based).
// OTP login hata diya gaya — login ab password se hota hai (hash = SHA-256,
// kabhi plaintext nahi). Demo OTP 123456 sirf Forgot Password verify ke liye
// rehta hai. Sign Up hote hi auto-login + tobacco turant unlock (bina refresh).
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, ShieldCheck, X } from 'lucide-react'
import { useStore } from '../lib/store'
import { DEMO_MODE } from '../lib/firebase'
import { t } from '../lib/i18n'
import { normalizePhone } from '../lib/passwords'

const inputCls =
  'w-full rounded-xl border border-slate-300 px-3 py-3 text-base dark:border-white/20 dark:bg-white/5 dark:text-white'
const labelCls = 'block text-xs font-bold text-slate-600 dark:text-slate-300'

function PasswordInput({ value, onChange, placeholder, lang }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="new-password"
        className={`${inputCls} pr-14`}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? t(lang, 'hidePw') : t(lang, 'showPw')}
        className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300"
      >
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
        {show ? t(lang, 'hidePw') : t(lang, 'showPw')}
      </button>
    </div>
  )
}

export default function AuthModal() {
  const {
    authModal, closeAuth, openAuth,
    signUp, loginWithPassword, requestForgotOtp, verifyForgotOtp, resetPassword,
    showToast, lang,
  } = useStore()
  const open = authModal?.open === true
  const tab = authModal?.tab === 'signup' ? 'signup' : 'login'

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [shopName, setShopName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [declared18, setDeclared18] = useState(false)
  const [declared100Yard, setDeclared100Yard] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [forgotStep, setForgotStep] = useState('id') // 'id' | 'otp' | 'new'
  const [forgotPhone, setForgotPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const [fallbackOtp, setFallbackOtp] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [newConfirm, setNewConfirm] = useState('')
  const [resetDone, setResetDone] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Modal khulte hi fresh state: sahi tab, saaf form, koi purana error nahi.
  useEffect(() => {
    if (!open) return
    setIdentifier('')
    setPassword('')
    setShopName('')
    setOwnerName('')
    setPhone('')
    setEmail('')
    setConfirmPassword('')
    setDeclared18(false)
    setDeclared100Yard(false)
    setForgot(false)
    setForgotStep('id')
    setForgotPhone('')
    setOtp('')
    setConfirmation(null)
    setFallbackOtp(false)
    setNewPassword('')
    setNewConfirm('')
    setResetDone(false)
    setError('')
    setBusy(false)
  }, [open])

  const switchTab = (next) => {
    setError('')
    setForgot(false)
    setResetDone(false)
    openAuth(next)
  }

  const doLogin = async () => {
    setError('')
    if (!String(identifier || '').trim() || !password) {
      setError(t(lang, 'errNoAccount'))
      return
    }
    setBusy(true)
    try {
      await loginWithPassword(identifier.trim(), password)
      showToast('Login ho gaya. Welcome!')
      closeAuth()
    } catch (e) {
      setError(e.message || t(lang, 'errWrongPassword'))
    } finally {
      setBusy(false)
    }
  }

  const doSignUp = async () => {
    setError('')
    setBusy(true)
    try {
      await signUp({
        shopName, ownerName, phone: normalizePhone(phone), email,
        password, confirmPassword, declared18, declared100Yard,
      })
      showToast('Account ban gaya — Welcome! Tobacco unlock ho gaya.')
      closeAuth()
    } catch (e) {
      setError(e.message || 'Sign Up nahi ho paya.')
    } finally {
      setBusy(false)
    }
  }

  const doForgotSend = async () => {
    setError('')
    if (!String(identifier || '').trim()) {
      setError(t(lang, 'errNoAccount'))
      return
    }
    setBusy(true)
    try {
      const res = await requestForgotOtp(identifier.trim())
      setForgotPhone(res.phone)
      setConfirmation(res.confirmation || null)
      setFallbackOtp(res.fallback === true)
      setForgotStep('otp')
      showToast(t(lang, 'forgotSent'))
    } catch (e) {
      setError(e.message || t(lang, 'errNoAccount'))
    } finally {
      setBusy(false)
    }
  }

  const doForgotVerify = async () => {
    setError('')
    if (otp.length !== 6) {
      setError(t(lang, 'errOtp6'))
      return
    }
    setBusy(true)
    try {
      await verifyForgotOtp(otp, confirmation)
      setForgotStep('new')
    } catch (e) {
      setError(e.message || t(lang, 'errOtpWrong'))
    } finally {
      setBusy(false)
    }
  }

  const doReset = async () => {
    setError('')
    setBusy(true)
    try {
      await resetPassword(forgotPhone, newPassword, newConfirm)
      setResetDone(true)
    } catch (e) {
      setError(e.message || 'Password badal nahi paya.')
    } finally {
      setBusy(false)
    }
  }

  const title = forgot
    ? t(lang, 'forgotPassword')
    : tab === 'signup'
      ? t(lang, 'signup')
      : t(lang, 'login')

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={closeAuth} />
          <motion.div
            className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#14211a]"
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            <button onClick={closeAuth} aria-label="Band karein" className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white">
              <X size={18} />
            </button>
            <div className="flex items-center gap-2">
              <ShieldCheck className="text-emerald-700 dark:text-emerald-300" size={24} />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{title}</h2>
            </div>
            {DEMO_MODE && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                Demo Mode — koi asli Firebase project nahi joda. Forgot Password ka OTP <b>123456</b> hai.
              </p>
            )}

            {/* Tabs (sirf Login/Sign Up — Forgot tab nahi hai) */}
            {!forgot && (
              <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/10">
                <button onClick={() => switchTab('login')} className={`rounded-lg py-2 text-sm font-bold ${tab === 'login' ? 'bg-white text-emerald-800 shadow dark:bg-[#14211a] dark:text-emerald-200' : 'text-slate-500 dark:text-slate-300'}`}>
                  {t(lang, 'login')}
                </button>
                <button onClick={() => switchTab('signup')} className={`rounded-lg py-2 text-sm font-bold ${tab === 'signup' ? 'bg-white text-emerald-800 shadow dark:bg-[#14211a] dark:text-emerald-200' : 'text-slate-500 dark:text-slate-300'}`}>
                  {t(lang, 'signup')}
                </button>
              </div>
            )}

            {forgot ? (
              <div className="mt-4 space-y-3">
                {resetDone ? (
                  <div className="space-y-3">
                    <p className="rounded-xl bg-emerald-50 px-3 py-3 text-sm font-bold text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
                      {t(lang, 'resetDone')}
                    </p>
                    <button
                      onClick={() => { setForgot(false); setResetDone(false); switchTab('login') }}
                      className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white"
                    >
                      {t(lang, 'backToLogin')}
                    </button>
                  </div>
                ) : forgotStep === 'id' ? (
                  <div className="space-y-3">
                    <div>
                      <label className={labelCls}>{t(lang, 'mobileOrEmail')}</label>
                      <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="9876543210 / naam@gmail.com" className={`${inputCls} mt-1`} />
                    </div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Registered mobile number ya email daalein — usi par OTP verify hoga.</p>
                    {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                    <button onClick={doForgotSend} disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50">
                      {busy ? 'Bhej rahe hain…' : t(lang, 'sendOtpBtn')}
                    </button>
                    <button onClick={() => { setForgot(false); setError('') }} className="w-full py-1 text-xs font-semibold text-slate-500">{t(lang, 'backToLogin')}</button>
                  </div>
                ) : forgotStep === 'otp' ? (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-300">+91 {forgotPhone} par OTP verify karein.</p>
                    {(DEMO_MODE || fallbackOtp) && (
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                        Firebase SMS free plan par band hai, isliye Demo OTP <b>123456</b> daalein.
                      </p>
                    )}
                    <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="6-digit OTP" className="w-full rounded-xl border border-slate-300 px-3 py-3 text-center text-xl font-extrabold tracking-[0.4em] dark:border-white/20 dark:bg-white/5 dark:text-white" />
                    {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                    <button onClick={doForgotVerify} disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50">
                      {busy ? 'Check kar rahe hain…' : t(lang, 'verifyOtpBtn')}
                    </button>
                    <button onClick={() => setForgotStep('id')} className="w-full py-1 text-xs font-semibold text-slate-500">Number badalna hai?</button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className={labelCls}>{t(lang, 'newPassword')}</label>
                      <div className="mt-1"><PasswordInput value={newPassword} onChange={setNewPassword} placeholder="Kam se kam 6 characters" lang={lang} /></div>
                    </div>
                    <div>
                      <label className={labelCls}>{t(lang, 'confirmPassword')}</label>
                      <div className="mt-1"><PasswordInput value={newConfirm} onChange={setNewConfirm} placeholder="Password dobara daalein" lang={lang} /></div>
                    </div>
                    {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                    <button onClick={doReset} disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50">
                      {busy ? 'Badal rahe hain…' : t(lang, 'resetPasswordBtn')}
                    </button>
                  </div>
                )}
              </div>
            ) : tab === 'login' ? (
              <div className="mt-4 space-y-3">
                <div>
                  <label className={labelCls}>{t(lang, 'mobileOrEmail')}</label>
                  <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="9876543210 / naam@gmail.com" className={`${inputCls} mt-1`} />
                </div>
                <div>
                  <label className={labelCls}>{t(lang, 'password')}</label>
                  <div className="mt-1"><PasswordInput value={password} onChange={setPassword} placeholder="Aapka password" lang={lang} /></div>
                </div>
                {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                <button onClick={doLogin} disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {busy ? 'Login ho raha hai…' : t(lang, 'loginBtn')}
                </button>
                <div className="flex items-center justify-between pt-1">
                  <button onClick={() => { setError(''); setForgot(true); setForgotStep('id'); setResetDone(false) }} className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {t(lang, 'forgotPassword')}
                  </button>
                  <button onClick={() => switchTab('signup')} className="text-xs font-bold text-slate-500 dark:text-slate-300">
                    {t(lang, 'noAccount')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div>
                  <label className={labelCls}>{t(lang, 'shopName')} *</label>
                  <input value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Dukaan ka naam" className={`${inputCls} mt-1`} />
                </div>
                <div>
                  <label className={labelCls}>{t(lang, 'ownerName')}</label>
                  <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Owner ka naam" className={`${inputCls} mt-1`} />
                </div>
                <div>
                  <label className={labelCls}>Mobile Number *</label>
                  <div className="mt-1 flex items-stretch overflow-hidden rounded-xl border border-slate-300 dark:border-white/20 dark:bg-white/5 focus-within:border-emerald-600">
                    <span className="flex items-center bg-slate-100 px-3 text-base font-bold text-slate-700 dark:bg-white/10 dark:text-white">+91</span>
                    <input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder="9876543210" aria-label="10-digit mobile number" className="w-full px-3 py-3 text-base outline-none dark:bg-transparent dark:text-white" />
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">10-digit mobile number, e.g. 9876543210</p>
                </div>
                <div>
                  <label className={labelCls}>{t(lang, 'emailOpt')}</label>
                  <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="naam@gmail.com" inputMode="email" className={`${inputCls} mt-1`} />
                </div>
                <div>
                  <label className={labelCls}>{t(lang, 'password')} *</label>
                  <div className="mt-1"><PasswordInput value={password} onChange={setPassword} placeholder="Kam se kam 6 characters" lang={lang} /></div>
                </div>
                <div>
                  <label className={labelCls}>{t(lang, 'confirmPassword')} *</label>
                  <div className="mt-1"><PasswordInput value={confirmPassword} onChange={setConfirmPassword} placeholder="Password dobara daalein" lang={lang} /></div>
                </div>
                <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={declared18} onChange={(e) => setDeclared18(e.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" />
                  Main 18 saal ya usse zyada ka hoon.
                </label>
                <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input type="checkbox" checked={declared100Yard} onChange={(e) => setDeclared100Yard(e.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" />
                  Meri dukaan kisi school ke 100-yard ke andar nahi hai (COTPA).
                </label>
                {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                <button onClick={doSignUp} disabled={busy} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {busy ? 'Account ban raha hai…' : t(lang, 'createAccount')}
                </button>
                <button onClick={() => switchTab('login')} className="w-full py-1 text-xs font-semibold text-slate-500">
                  {t(lang, 'haveAccount')}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
