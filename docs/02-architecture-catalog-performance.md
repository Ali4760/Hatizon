# Architecture for Product Management and Store Performance

Use one Next.js and TypeScript application with three parts that share the same backend. The public storefront serves shoppers, the manager panel serves staff, and server-side commerce modules handle catalog, inventory, checkout, payments, and fulfillment. Managed PostgreSQL stores commerce records. Object storage holds source photos and serves optimized versions through a content delivery network (CDN). A background worker handles supplier imports, image processing, notifications, payment reconciliation, and expired reservations with durable retries. Keep the application and database in the same region and measure latency from Pakistan before choosing it. [Next.js server and client components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

```text
Shopper → Storefront ┐
                     ├→ Commerce backend → PostgreSQL
Staff → Manager panel┘          │
                               ├→ Product image storage → CDN → Shopper
                               ├↔ Merchant payment gateway
                               └→ Background jobs → Notifications and courier updates
```

Keep source control, domain registration, infrastructure, database backups, and payment accounts under the business's ownership. Use separate staging and production databases and credentials. Keep schema migrations and data export procedures in the project so hosting can change later. Start with indexed PostgreSQL search over product names, brands, models, SKUs, and curated synonyms such as “handsfree” and “wired earphones.” Review search quality before adopting a separate search service.

## Product records

| Record | What it contains |
| --- | --- |
| Product | Name, brand, model, category, URL slug, descriptions, searchable specs, compatibility, box contents, warranty, media, and draft or published status |
| Variant | Unique SKU, sellable options such as color or length, PKR price, weight and package size, and sellable status. A product with one option still has one SKU. |
| Inventory | Physical on-hand quantity, temporary reservations, committed units for orders awaiting dispatch, and a ledger of stock movements with reasons |
| Supplier listing | Source, optional product link, external product and variant IDs, supplier cost and its update time, media permissions, import history, and fulfillment method |
| Order | Customer contact and delivery details, item and price snapshots, payment attempts, delivery and tracking history, and return and refund records |

Define required fields per category. For audio, include connection type, mic support, and battery information where applicable. For cables, capture both connectors, length, power rating, and data or video support. For watches, capture compatible operating systems, size, charging method, and warranty. Keep technical claims tied to supplier evidence or verified specifications. Keep sourcing records and capture serial numbers during dispatch for products whose warranties require them.

Give staff a publish checklist for the exact model and selected variants. Record condition, compatibility, what is included, and which party handles warranty claims. Check a sample from each launch supplier against its listing, including advertised charging and data functions where relevant. Keep supplier invoice and compliance evidence on the internal record. Give managers a way to pause a variant immediately and identify affected orders by SKU and batch or serial number where recorded.

## Adding and maintaining products

1. Staff sign in with an individual account and multifactor authentication. A catalog manager starts a draft from scratch, uploads a Markaz or authorized supplier file, or uses a supported source link once its connector is available. The manager selects the category and checks its required specs. See the [supplier import workflow](05-supplier-product-import.md).
2. The manager creates SKUs for the options, enters authorized prices, records opening stock, and uploads labeled photos. The server checks required fields, unique SKUs, valid price and quantity ranges, and image readiness.
3. The manager previews the product on mobile and desktop, then publishes it. Publishing refreshes the relevant product and category caches and adds the listing to site search and the sitemap. Out-of-stock listings may stay visible with purchasing disabled.
4. Staff can revise descriptions, adjust prices, receive stock, or archive a listing. Log the actor, time, and old and new values for price and stock changes. Past order lines retain the product name, options, SKU, and the amount charged at the time of purchase.
5. Order staff use the order queue to pick and pack, add courier tracking, handle delivery exceptions, and initiate approved returns. Finance staff use the payment queue to recheck pending transactions, review discrepancies, and reconcile refunds and payouts. The owner manages staff access, payment settings, and refund authority.

## Speed with product photos

- Use the same aspect ratio for product card photos. On upload, validate and re-encode images, remove unnecessary metadata, and generate a set of size variants in AVIF or WebP with a fallback as needed. Keep full-resolution originals away from public pages.
- Serve images from the CDN with responsive size hints and explicit dimensions. Prioritize the one likely largest image above the fold. Lazy-load the rest of the product grid and secondary gallery images. Load zoom-size photos on demand.
- Cache anonymous home, category, and product pages at the edge. Invalidate them on catalog changes. Keep personalized pages and checkout responses out of shared caches. At checkout, fetch current prices and stock from the backend even if a catalog page was served from cache.
- Render the initial catalog and product content on the server. Keep client JavaScript focused on search filters, variant selection, cart, and checkout. Limit third-party scripts and keep marketing tags off checkout. Use short paginated results and load more images as the shopper scrolls or changes page.
- Test home, category, and product pages before launch on a mid-range Android device or equivalent throttled mobile profile. Use an initial budget of 500 KB of first-party transferred resources through the first viewport on a cold load for each of these pages. After launch, measure the mobile 75th percentile and target LCP at or below 2.5 seconds, INP at or below 200 ms, and CLS at or below 0.10. Check card and wallet redirects separately on real phones. [Core Web Vitals thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds)

Give each published product a stable URL with canonical metadata and accurate price and availability markup. Include category and product pages in the sitemap. Keep cart, checkout, private order pages, and internal search results out of search indexing. Validate that the visible offer matches the structured data. [Google Search product documentation](https://developers.google.com/search/docs/appearance/structured-data/product)
