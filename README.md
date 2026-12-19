# PanTrade B2B — Full-Stack Production Web App

React 18+ (Vite) + Tailwind CSS + Framer Motion + Lucide icons + Firebase v10
Modular SDK. Mobile-first PWA. **Branding is only "PanTrade B2B" — no city,
area or radius limit is written anywhere in the UI, docs or code.**

The single-file HTML prototype is **not** touched — it stays at
`../pantrade-b2b-webapp/index.html` as a backup.

## Quick start (Demo Mode — no Firebase needed)

```bash
cd pantrade-b2b-react
npm install
npm run dev        # http://localhost:5173
```

With no `.env` the app runs in **Local / Demo Mode** with the 7 pre-seeded
SKUs, full retailer UI and full Admin Panel — nothing crashes.

- **Retailer login:** any 10-digit mobile (starting 6–9) → Demo OTP **123456**
  (shown in the UI). Tick both declarations (18+ and 100-yard school distance).
- **Tobacco unlock:** login, then go to `/admin` and approve the retailer under
  **KYC Approvals**. Until then, tobacco SKUs (HSN 2402/2403) stay locked.
- **Admin Panel (`/admin`):** Demo owner PIN **1234** (change via
  `VITE_DEMO_ADMIN_PIN` in `.env`).
- **Data:** Demo Mode stores everything in `localStorage` (`pantrade_react_v1`).

## Firebase Mode (real OTP / Firestore / Storage)

```bash
cp .env.example .env
# Fill VITE_FIREBASE_* from Firebase Console → Project settings → Your apps → Web app
npm run dev
```

### Demo Mode → Live Mode switch (jab Firebase keys mil jayein)

1. Firebase Console mein project banayein (agar nahi hai): **Authentication →
   Sign-in method → Phone** ON karein, aur **Firestore Database** + **Storage**
   create karein.
2. **Project settings → Your apps → Web app** se keys copy karke `.env` mein
   `VITE_FIREBASE_*` bharein (`.env.example` mein saari keys listed hain).
   `VITE_DISTRIBUTOR_WHATSAPP=918429569372` aur `VITE_DEMO_ADMIN_PIN` waise hi
   rehne dein. `.env` kabhi commit na karein (`.gitignore` mein hai).
3. Rules deploy karein: `firebase deploy --only firestore:rules`
   (`firestore.rules` final hai — retailers sirf apne orders/products padh
   sakte hain, `tobaccoEligible`/`isAdmin` khud se approve nahi kar sakte,
   products/rates aur KYC sirf admin likh sakta hai).
4. Netlify (ya local) par **deploy karne se pehle** wahi `VITE_FIREBASE_*`
   keys Netlify → Site settings → Environment variables mein bhi daalein,
   phir rebuild karein.
5. `npm run build` + `npm run preview` se verify karein — app ab Live Mode
   mein chalegi (header mein "DEMO MODE" nahi dikhega). Demo Mode ka local
   data (`localStorage`) Live Mode mein transfer nahi hota — seed products
   Firestore mein ek baar **Admin → Bulk Import → JSON Template** se upload
   kar dein.

What changes when keys are present:

What changes when keys are present:

- **Auth:** real Firebase Phone OTP via invisible reCAPTCHA (`+91`).
  Enable Phone sign-in in Firebase Console → Authentication → Sign-in method.
- **Firestore:** products / orders / retailers sync in real time.
  Deploy the rules first: `firebase deploy --only firestore:rules` (see `firestore.rules`).
- **Storage:** product photos upload to Firebase Storage (Demo Mode stores them
  as local data URLs instead).
- **Seed data:** in Firebase Console → Firestore, create a `products` collection
  and add the 7 SKUs from `src/lib/seed.js` (or run the app once in Demo Mode —
  the seed list is the same).

## Routes

| Route | What it is |
|---|---|
| `/` | Retailer app — catalog, Quick-View, cart, checkout |
| `/orders` | Orders & Khata — live status tracker, Repeat Order, Order Bill print/PDF |
| `/admin` | Owner Admin Panel (protected) — order queue, rate & stock, products, KYC |

## Features

- **Catalog:** bento cards, search + category filters, real image support with
  crisp inline-SVG/gradient fallback (no external image URLs).
- **Quick-View:** Framer Motion spring bottom-sheet (desktop: centered modal),
  HSN, live stock badge, Bulk Slab Savings Meter, net wholesale rate,
  sticky MOQ stepper.
- **Cart & checkout:** minus logic exactly `cur <= moq ? 0 : cur - step`;
  ₹1,000+ free-delivery progress bar; Cash / UPI on Delivery; order saves to
  Firestore (or local demo store) + optional WhatsApp PO alert to
  `918429569372` (set `VITE_DISTRIBUTOR_WHATSAPP` to change).
- **Net pricing (no tax in app):** Total Payable = Sum of (Unit Rate × Qty) + delivery
  (FREE at ₹1,000+ subtotal). Classic Milds ×5 = ₹15,750, Rajnigandha ×10 = ₹7,800,
  Betel Leaves ×1 = ₹1,850.
- **Admin:** live order queue with 1-click status (Accept → Pack → Dispatch →
  Delivered) + picking summary; inline rate/stock quick-edit (reflects
  instantly); product add/edit/delete + photo upload; 1-click KYC approve /
  tobacco-access toggle.
- **Bulk Import (Admin → Bulk Import):** CSV/JSON file upload ya paste, template
  download (7 seed SKUs ke saath), per-row validation (galat HSN, moq/step,
  negative price/stock pakda jata hai), preview table, phir confirm — default
  add/update by id, purane products delete nahi hote.
- **PWA:** `manifest.webmanifest` (name "PanTrade B2B", display standalone,
  192/512 px icons + maskable icons) + service worker (`public/sw.js`, app shell
  offline cache) + "Add to Home Screen" install banner (`beforeinstallprompt`).
  Android par install karne ke baad app standalone chalti hai. Safe-area insets
  aur 390 px par zero horizontal overflow.

## Build & verify

```bash
npm run build   # must pass with zero errors
npm run preview # serves dist/ on http://localhost:4173
```

## Deploy

See [NETLIFY.md](NETLIFY.md) for the Netlify guide (build command
`npm run build`, publish directory `dist`, SPA redirect included).

## Limitations (honest)

- Real Firebase Phone OTP needs a real Firebase project with Phone sign-in
  enabled and a verified domain; Demo OTP `123456` is only for local testing.
- The production JS bundle is ~1 MB (334 kB gzip) because the Firebase SDK is
  bundled — acceptable for this app, and code-splitting is the next optimisation.
- No BullMQ/worker tier, no NIC e-invoicing — the Order Bill is a printable
  estimate, not a government invoice.
- School-coordinate verification for the 100-yard rule is a self-declaration in
  the app; a verified school registry is a go-live blocker, not part of this build.
