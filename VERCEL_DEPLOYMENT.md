# Deploying 100KSOON Store to Vercel

This project uses Vite + React on the frontend, Vercel Serverless Functions (`api/[...slug].ts`, `api/webhooks/razorpay.ts`, `api/cron/scheduler.ts`) backed by a shared async Express app (`server/app.ts`), and **Turso (libSQL)** (`@libsql/client`) for persistent serverless storage.

## 1. Create a Persistent Turso Database

1. Sign up or log in at [turso.tech](https://turso.tech) and install the Turso CLI (or use the Turso Web Dashboard).
2. Create a database (for example, in Mumbai `bom` or Singapore `sin`):
   ```bash
   turso db create 100ksoon-store
   turso db show 100ksoon-store --url
   turso db tokens create 100ksoon-store
   ```
3. Save the `TURSO_DATABASE_URL` (`libsql://...`) and `TURSO_AUTH_TOKEN`.
   - On first request in production, `ensureDbInitialized()` automatically creates all tables and seeds the 100KSOON catalog, stock flags, MediaFire links, and initial license keys.

## 2. Configure Environment Variables in Vercel

In **Vercel Project Settings -> Environment Variables**, add the following for **Production** (and Preview if desired):

| Variable | Required | Purpose |
| --- | --- | --- |
| `TURSO_DATABASE_URL` | **Yes** | Your `libsql://...` database URL from Turso |
| `TURSO_AUTH_TOKEN` | **Yes** | Your Turso database auth token |
| `SESSION_SECRET` | Recommended | Random 32+ byte hex secret for signing user/admin JWTs across serverless instances |
| `CRON_SECRET` | Recommended | Secret header token used by Vercel Cron when calling `/api/cron/scheduler` |
| `RAZORPAY_KEY_ID` | For live checkout | Your Razorpay Key ID (`rzp_live_...` or `rzp_test_...`) |
| `RAZORPAY_KEY_SECRET` | For live checkout | Your Razorpay Key Secret for order creation & HMAC signature verification |
| `RAZORPAY_WEBHOOK_SECRET` | For live webhooks | Secret configured in Razorpay Webhooks dashboard |
| `ADMIN_PASSCODE` | Optional | Fixed Developer Access passcode (if omitted, claim it once in Developer Access UI) |
| `VAPID_PUBLIC_KEY` | Optional | Web Push VAPID public key (auto-generated & persisted in DB if omitted) |
| `VAPID_PRIVATE_KEY` | Optional | Web Push VAPID private key |
| `VAPID_SUBJECT` | Optional | Contact URI such as `mailto:support@100ksoon.store` |

Generate `SESSION_SECRET` and `CRON_SECRET` locally with:
```bash
openssl rand -hex 32
```

Generate optional Web Push VAPID keys locally with:
```bash
npx web-push generate-vapid-keys
```

## 3. Configure Razorpay Webhook (Live Payments)

1. Deploy the project once so you have your production URL (e.g. `https://your-app.vercel.app`).
2. Open **Razorpay Dashboard -> Account & Settings -> Webhooks -> Add New Webhook**.
3. Set **Webhook URL** to:
   ```text
   https://your-app.vercel.app/api/webhooks/razorpay
   ```
4. Set a strong **Secret** and copy the exact same value into Vercel's `RAZORPAY_WEBHOOK_SECRET` env var.
5. Enable events:
   - `payment.captured`
   - `order.paid`
   - `payment.failed`

## 4. Deploy to Vercel

### Option A: GitHub Integration (Recommended)
1. Push this repository to GitHub (`.data/`, `.env`, `dist/`, and `node_modules/` are ignored).
2. Go to [vercel.com/new](https://vercel.com/new) and import your repository.
3. Keep the detected framework (`Vite` — `vercel.json` sets `buildCommand: "npm run build"` and `outputDirectory: "dist"`).
4. Add the Environment Variables from Step 2 and click **Deploy**.

### Option B: Vercel CLI
```bash
npm install -g vercel
vercel login
vercel
vercel --prod
```

## 5. Verify Production Deployment

1. Check database & runtime health:
   - `GET https://your-app.vercel.app/api/health` -> should return `{"ok":true,"database":"turso",...}`
2. Check storefront bootstrap:
   - `GET https://your-app.vercel.app/api/storefront`
3. Open Developer Access in the About page to verify admin authentication (`ADMIN_PASSCODE` or first-run claim), stock toggles, MediaFire links, license key batches, and image uploads (stored in `uploaded_assets` and served at `/api/assets/:id`).

## Notes on Vercel Cron Schedule

`vercel.json` sets the cron schedule to `"0 0 * * *"` (once daily) so it deploys on both **Vercel Hobby** and **Vercel Pro**. If you are on Vercel Pro and want minute-by-minute scheduled push dispatch, update `"schedule"` in `vercel.json` to `"* * * * *"`.
