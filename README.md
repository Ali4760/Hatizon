# Hatizon

Hatizon is a Next.js and TypeScript storefront for gym products and tech accessories with an authenticated manager panel, Cloud Firestore catalog storage, GitHub-backed image uploads, and WhatsApp checkout.

## Run locally

Use Node.js 22 or newer. In PowerShell:

```powershell
npm ci
$env:HAZITON_DEMO_ADMIN = '1'
npm run dev
```

Without Firestore credentials, local development automatically uses an in-memory catalog (`HAZITON_CATALOG=memory`) preloaded with sample items. Open [Storefront](http://127.0.0.1:3000/) and [Manager panel](http://127.0.0.1:3000/manage).

## Catalog, photos, and WhatsApp checkout

- **Own products & GitHub photos:** In **Products → Add product**, photos uploaded in the manager panel are converted to WebP (`sharp`), committed to `Ali4760/Hatizon-images` via the GitHub API (`GITHUB_TOKEN`), and served via jsDelivr (`https://cdn.jsdelivr.net/gh/Ali4760/Hatizon-images@main/...`).
- **Markaz imports:** In **Import products**, upload a Markaz CSV/XLSX export to create unpublished drafts. Approved `static.markaz.app/appContentImages/` URLs load directly in the browser without rehosting.
- **Batch publishing:** Save multiple products as drafts with photos, review them, select the ready drafts in **Products**, and click **Publish selected** to push them live together without redeploying the site.
- **WhatsApp checkout:** Shoppers add items to their cart, optionally enter a city/name/address, get a server-verified PKR quote (`/api/cart/quote`), and tap **Order on WhatsApp** to open a pre-filled `wa.me` chat.

## Deployment (Firebase App Hosting + Firestore)

1. Enable **Cloud Firestore** (Native mode) in Firebase project `hatizon-38a30` and deploy `firestore.rules`.
2. Set production secrets in Firebase App Hosting:
   - `GITHUB_TOKEN` (fine-grained token limited to `Ali4760/Hatizon-images` with Contents Read/Write)
   - `HAZITON_ADMIN_EMAIL`, `HAZITON_ADMIN_PASSWORD_HASH`, `HAZITON_SESSION_SECRET`, `HAZITON_ADMIN_TOTP_SECRET`
3. Uncomment those secrets in `apphosting.yaml`.
4. Seed the initial catalog (optional) with `npm run seed` after authenticating with Google Cloud ADC.
5. Run `npm run typecheck`, `npm test`, and `npm run build` before deploying (`firebase deploy --only apphosting,hosting`).
