// PanTrade B2B — Firebase v10 Modular SDK (LAZY-LOADED).
// All keys come from .env (VITE_FIREBASE_*). If any key is missing the app
// runs in Local / Demo Mode with pre-seeded data and never crashes.
//
// IMPORTANT (code-splitting): this module must NOT statically import any
// 'firebase/*' package. The Firebase SDK (~600 KB) is loaded on demand by
// loadFirebase() via dynamic import(), so it lands in its own chunk and the
// main JS chunk stays small. Anything that only needs the env-derived
// constants (DEMO_MODE, DISTRIBUTOR_WHATSAPP, ADMIN_USERNAME) can import
// this file for free — no Firebase code ships with it.
const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '',
}

export const DEMO_MODE = !cfg.apiKey || !cfg.projectId
export const DISTRIBUTOR_WHATSAPP =
  import.meta.env.VITE_DISTRIBUTOR_WHATSAPP || '918429569372'
// Admin login (username + password). Credentials come from env vars —
// the password is stored ONLY as a SHA-256 hash (VITE_ADMIN_PASSWORD_SHA256),
// never in plaintext, and never in the public repo. Set both vars in Vercel:
//   VITE_ADMIN_USERNAME=admin
//   VITE_ADMIN_PASSWORD_SHA256=<sha256 of the password>
// Without the hash configured, Admin login is refused (no PIN fallback in
// production). This is an app-level gate: owner costs stay protected by
// Firestore rules regardless of this login.
export const ADMIN_USERNAME = import.meta.env.VITE_ADMIN_USERNAME || 'admin'
export const ADMIN_PASSWORD_SHA256 = import.meta.env.VITE_ADMIN_PASSWORD_SHA256 || ''

// Live Mode = real Firebase keys are configured (Demo Mode otherwise).
export const isFirebaseReady = () => !DEMO_MODE

// Lazily initialise Firebase once, then reuse the same instances.
// Returns { app, auth, db, storage }. Throws if initialisation fails.
let firebasePromise = null
export function loadFirebase() {
  if (!firebasePromise) {
    firebasePromise = (async () => {
      const { initializeApp } = await import('firebase/app')
      const { getAuth } = await import('firebase/auth')
      const { getFirestore } = await import('firebase/firestore')
      const { getStorage } = await import('firebase/storage')
      const app = initializeApp(cfg)
      return {
        app,
        auth: getAuth(app),
        db: getFirestore(app),
        storage: getStorage(app),
      }
    })().catch((e) => {
      console.error('[PanTrade] Firebase init failed, falling back to Demo Mode:', e)
      firebasePromise = null
      throw e
    })
  }
  return firebasePromise
}
