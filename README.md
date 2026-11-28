# Haziton

Haziton is an independent Next.js and TypeScript storefront for gym products and tech accessories with an authenticated manager panel. The local preview uses an embedded PostgreSQL database and a fictional catalog. A configured `DATABASE_URL` uses managed PostgreSQL without the preview data.

## Run the local preview

Use Node.js 22 or newer. From PowerShell in the project folder, run:

```powershell
npm ci
$env:HAZITON_DEMO_ADMIN = '1'
$env:HAZITON_DEMO_PAYMENTS = '1'
npm run dev
```

Open [Storefront](http://127.0.0.1:3000/) and [Manager panel](http://127.0.0.1:3000/manage). The manager's **Enter local demo** action works only on loopback in development with the demo enabled. Use fictional contact details on the sample checkout. The preview card, Easypaisa, and JazzCash choices test the same order and inventory flow without moving money.

The default local database and uploaded photos live under `.haziton/`. Set `HAZITON_DATA_DIR` to a fresh directory under `.haziton/` to try the seeded catalog in a separate database. Run `npm run build` to check the production build and `npm run typecheck` for the TypeScript check.

## Catalog and order workflow

- Use **Products → Add product** for Haziton's own inventory. Use **Import products → Open Markaz export** to favourite Markaz products, set selling prices, and download its Excel/CSV file, then upload it to Haziton. Import creates unpublished drafts, preserves Markaz SKUs, and starts inventory at zero. Review and complete each listing, then set confirmed sellable stock before publishing. The catalog can filter **My products** and **Markaz products**. Markaz image links resolve to the original HTTPS images on `static.markaz.app/appContentImages/` and load directly in the browser. They are not downloaded or rehosted by Haziton. Re-importing fills empty Markaz photo galleries while preserving prices, stock, and existing photo selections. Haziton's own photo uploads still use local media storage. `HAZITON_IMPORT_IMAGE_HOSTS` applies to the generic supplier file endpoint, not direct Markaz images. Markaz's export is a snapshot, with no automatic catalog feed or product-link import.
- Shoppers can search, filter, choose variants, estimate city delivery, and check out as guests. The server reads current prices and stock, requires approval of the current quote, holds stock, and reuses the order when a checkout is retried. A private order link shows payment and delivery status.
- The manager can check payment status, review orders, and record packing, dispatch, tracking, delivery, and returns. There is no manual action to mark an online order paid.

## Categories, offers, and direct checkout

Choose a primary category in **Products → Edit**. Markaz imports suggest a category from the export's category/type column and retain tags as editable search keywords. Review the category before publishing. Published custom categories appear in the storefront navigation, category tiles, and shop filters. Customer search ranks names, keywords, categories, variant names/SKUs, specifications, and descriptions, with common related terms such as earbuds/earphones and pre-workout/preworkout.

Use **Discounts** for site-wide and category percentage offers, including the Gym and Tech collections. Use the product editor for a product discount and **Free delivery for this product**. Percentages are whole numbers from 0 to 99. The highest applicable percentage applies once, without stacking. Regular variant prices remain editable in the manager. Storefront sale prices and server quotes use the same rules. Delivery is free when every item qualifies; mixed carts retain the normal delivery charge. Coverage checks still apply. Changed discounts or delivery settings invalidate an earlier checkout quote.

**Buy now** checks out the selected variant directly and keeps the saved cart for later. Products with multiple variants require selecting an option on the product page. The server resolves the SKU, current selling price, stock, discounts, and delivery. URL or browser-supplied prices never determine the order amount. Run `npm test` for pricing, search, import, authentication, stale-quote, and image-validation checks. Commerce integration tests use an isolated in-memory database.

## Requirements for a live launch

The production gateway adapter and authenticated payment notifications require Haziton's merchant account, current integration documentation, and sandbox credentials. Refund processing, bank settlement matching, and order email delivery also need production integrations. The supplied Markaz Excel export has one watch, one variant, and five image links. Direct photos depend on Markaz keeping those URLs publicly available. The preview stores Haziton's own uploaded photos on disk, so choose persistent production media storage for those uploads. Secure the owner account with MFA, and configure taxes, actual courier rates, policies, and support contacts before taking orders.

See the [store plan](docs/01-store-plan.md), [launch checks](docs/04-delivery-and-launch.md), and [.env.example](.env.example) for the rest of the launch configuration.

## Preview imagery

The built-in image generation tool created supplement, lifting-accessory, and headphone campaign photos for the rotating hero and small product packshots for the category tiles. The WebP assets are in `public/products/`, including `training-fuel-hero.webp`, `lifting-gear-hero.webp`, `hero.webp`, and `protein.webp`. Replace them with authorized photos of the actual SKUs before launch. Supplement ingredients, allergens, caffeine content, warnings, and directions must come from each verified product label. The approved orange emblem and uppercase HAZITON wordmark are in `public/haziton-logo.webp`, shared by the storefront and manager panel. The footer displays the same artwork on a white backing, and `app/icon.png` uses its orange emblem. The original selected concept and generation prompts are in `design/logo-concepts/`.
