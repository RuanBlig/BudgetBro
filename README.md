# BudgetBro

South African personal and business budgeting app. React + TypeScript + Vite + Tailwind front end, Express server (`server.ts`), Firestore persistence with a local `data/db.json` cache.

## Privacy: zero-knowledge encryption
- Budgets and goals are encrypted **in the user's browser** (AES-256-GCM) before they're saved. The server and database only ever hold scrambled data.
- The password never leaves the browser. It's turned into two keys (PBKDF2-SHA256, 600,000 rounds, then HKDF): an auth key the server checks, and an encryption key that stays on the device.
- Changing a password keeps all data. **Forgetting it and resetting starts the user with an empty account**, because nobody can decrypt the old data. Users are told this on the reset screen and can export PDF/JSON backups.
- Uploaded bank statements are read once by Gemini, never stored, and wiped from memory when the request ends.
- Readable on the server: name, email, mobile, city, and partner leads (needed for login, reset emails and callbacks).
- Turn **off** logging in Google AI Studio (Logs and Datasets) for the BudgetBro project, and use a billing-enabled (paid) key.

## Deploy on Hostinger (Node.js web app)
hPanel → Websites → Add Website → Node.js web app → import this GitHub repo, then use:

| Setting | Value |
|---|---|
| Framework / application type | Express |
| Node version | 20 or 22 |
| Build script | `build` |
| Output directory | leave blank |
| Entry file | `dist/server.js` |

Add the environment variables below, then deploy. If hPanel insists on an output directory, use `dist` with entry file `server.js`.

## Run it locally
`npm install`, then `npm run dev` (http://localhost:3000). `npm run build && npm start` runs the production build.

## Environment variables
| Name | Needed for |
|---|---|
| `JWT_SECRET` | Login tokens. Required in production. Any long random string. |
| `GEMINI_API_KEY` | Bank statement and old budget parsing. Server-side only. Use a paid (billing-enabled) key with logging off. |
| `APP_URL` | Your live URL, used in password reset links. |
| `RESEND_API_KEY` + `EMAIL_FROM` | Sending reset emails via Resend (recommended). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Alternative to Resend. |
| `FIREBASE_SERVICE_ACCOUNT` | Optional. Full service-account JSON on one line to sync data to Cloud Firestore. |

Without email keys, reset emails are printed to the server console instead of sent.

## Before launch (important)
- **Document parsing is free.** Bank statement and old budget parsing cost nothing to users, but each parse is a paid Google Gemini call for you. Each user is capped at 5 parses a day (`PARSES_PER_DAY` in `server.ts`). Set a monthly budget alert in Google Cloud so a spike can't surprise you.
- **Firestore**: lock client access with `allow read, write: if false;` (all access goes through the server). See `firebase-blueprint.json`.
- **POPIA**: partner leads (FinFix) are only saved after the user ticks a consent box. Add a privacy policy page before launch.
- PAYE estimator uses SARS 2026/27 tables (`src/lib/paye.ts`). Update each March after the Budget speech.

## Where things live
- `server.ts`: all API routes
- `src/server/`: database (`db.ts`), auth, email, Gemini document parsing (`gemini.ts`)
- `src/lib/crypto.ts`, `src/lib/account.ts`, `src/lib/vault.ts`: in-browser encryption, sign-in and encrypted storage
- `src/lib/`: shared templates, totals, PAYE, PDF export
- `src/pages/`, `src/components/`: screens
