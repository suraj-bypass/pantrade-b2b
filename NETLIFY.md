# PanTrade B2B — Netlify Deploy Guide

## 1. Build settings

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Publish directory | `dist` |
| Node version | 20+ (set in Netlify → Site settings → Build & deploy → Environment, or `.nvmrc`) |

## 2. SPA redirect (already included)

`public/_redirects` contains:

```
/*  /index.html  200
```

This makes `/orders` and `/admin` work on refresh / direct links.

## 3. Deploy from Git

1. Push this folder to a Git repo (GitHub / GitLab / Bitbucket).
2. Netlify → **Add new site → Import an existing project** → pick the repo.
3. Set the build command and publish directory above.
4. Deploy — Netlify runs `npm run build` and publishes `dist/`.

## 4. Environment variables (Firebase Mode)

Netlify → Site settings → Environment variables — add the same keys as in
`.env.example`:

```
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
VITE_FIREBASE_MEASUREMENT_ID   (optional)
VITE_DISTRIBUTOR_WHATSAPP=918429569372
VITE_DEMO_ADMIN_PIN=1234
```

Leave the `VITE_FIREBASE_*` keys **unset** to deploy in Demo Mode (seed data,
demo OTP `123456`, localStorage store).

Then trigger a redeploy (Deploys → Trigger deploy) after adding variables.

## 5. Deploy by drag-and-drop (no Git)

```bash
npm run build
```

Drag the `dist/` folder onto Netlify Drop (app.netlify.com/drop). Note: with
this method, environment variables cannot be set — the site runs in Demo Mode.

## 5b. Deploy from the CLI (needs a Netlify login first)

```bash
npx netlify login          # opens the browser — one-time OAuth login
npx netlify deploy --prod --dir=dist --message "PanTrade B2B"
```

The first deploy creates the site and prints the live URL. If the CLI says
"Not logged in", run `netlify login` in a browser session — the CLI cannot
log in by itself.

## 6. After deploy

- Open the site, add to home screen to test the PWA install.
- `/admin` → owner PIN (Demo Mode) or admin account (Firebase Mode).
- Firebase Mode: add your Netlify domain in Firebase Console →
  Authentication → Settings → Authorized domains, otherwise Phone OTP will fail.
- Deploy Firestore rules: `firebase deploy --only firestore:rules`.
