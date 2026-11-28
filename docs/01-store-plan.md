# Haziton Store Plan for Pakistan

**Status** · Proposed for approval before implementation

Build Haziton as an independent, single-merchant store for earbuds, headphones, wired handsfree, cables, smartwatches, and small tech accessories. Haziton should own its domain, code, catalog, order records, and service accounts. A private manager panel is part of the first release. Staff will use it to import and publish product listings, update prices and stock, manage orders, and review payment verification without editing code or asking for a deployment.

## Customer experience

Start with a mobile-first design. Use a light neutral background, charcoal text, one electric-blue accent, and consistently cropped product photography. The home page should show a featured collection, prominent search, and clear paths into Audio, Cables and Charging, Smartwatches, and Accessories. On product cards, show the model, PKR price, and stock status. Use useful filters such as connector, cable length, compatibility, brand, and price, with options that change by category.

Product pages should answer the questions that stop a purchase. Put the current price, variant selector, availability, delivery estimate, warranty summary, and add-to-cart action near the gallery. Include photos of ports, controls, and packaging where helpful. Make specs comparable across the catalog. A USB-C cable should say what it can charge, its length and wattage, and whether it supports data or video. A smartwatch should list phone compatibility and any app requirement. Show who provides the warranty and how a claim works.

Offer guest checkout with a mobile-friendly Pakistan address form and a visible breakdown of discounts, delivery, applicable taxes, and the final PKR total. Show supported payment methods and keep order status easy to find after a customer returns from their bank or wallet. Send order and shipment updates with a secure tracking link. Publish contact details and clear delivery, cancellation, returns, warranty, privacy, and terms pages. Design to WCAG 2.2 AA with keyboard navigation, visible focus, labeled controls, useful image descriptions, accessible errors, and sufficient contrast. [W3C accessibility guidelines](https://www.w3.org/TR/WCAG22/)

Let shoppers check delivery coverage, an estimated arrival window, and estimated shipping cost by city or postal area from the product page or cart. At checkout show the final delivery quote and a short return and warranty summary for the selected items. Give shoppers a **Track order** entry point and an itemized receipt with the seller's name and address. Put a **Get help** action on the order page for payment, delivery, and return questions. Use a business email address and, if staffed, a business WhatsApp number. [Punjab consumer protection provisions on receipts and returns](https://pccmdpunjab.gov.pk/custom/mateen/pdf/ruleregulation/20-Punjab%20Consumer%20Protection%20Act%202005.pdf)

## Release scope

| Area | First release | Add when demand warrants it |
| --- | --- | --- |
| Shopping | Home, search, category filters, product details, cart, and guest checkout | Product comparisons, verified-purchase reviews, wishlists, and optional customer accounts |
| Payments | Debit and credit cards, Easypaisa, and JazzCash through approved merchant services | Raast and cash on delivery if the business approves the operational and financial terms |
| Operations | Manager panel with Markaz export and authorized supplier file import, stock, pricing, order and payment queues, tracking, returns, refunds, and settlement checks | Paste-a-link import for approved marketplace connectors, supplier and courier automation, and multi-location stock |
| Growth | Search indexing, category merchandising, and privacy-conscious measurement of the checkout funnel | Opt-in stock alerts, bundles, promotions, and recommendations based on purchase data |

Use Daraz, Amazon, and Flipkart as benchmarks for product discovery, spec quality, delivery visibility, and returns. The default launch model has Haziton selling from one stock location, with imported listings available for the products it buys. Supplier fulfillment can be piloted for selected products once stock, payment collection, delivery, and returns are confirmed. Third-party seller onboarding, commissions, seller payouts, and marketplace moderation are outside this proposal.

## Decisions for approval

- **Storefront and operations.** Approve the single-merchant, one-stock-location scope, the mobile visual direction, guest checkout, and the manager panel. English and PKR are proposed for launch. Urdu can follow if there is demand.
- **Deployment.** Approve a custom TypeScript application backed by managed PostgreSQL and image storage. Select the hosting provider after checking cost, backups, and latency for buyers in Pakistan.
- **Product sourcing.** Approve the Markaz file import as the first integration. Decide whether Haziton will stock the imported items or pilot direct supplier fulfillment for any of them.
- **Payments.** Approve evaluating Premier PayFast first, with direct JazzCash and Easypaisa integrations as the fallback. Confirm whether cash on delivery is part of the first release. The current proposal keeps it optional.
- **Business inputs.** Set the initial categories and supplier inventory, delivery cities and courier, returns and warranty rules, and recurring operating budget. Confirm merchant eligibility and applicable tax and invoicing rules before launch.

## Supporting plans

- [Architecture, product listing, and performance](02-architecture-catalog-performance.md)
- [Checkout, payments, and security](03-checkout-payments-security.md)
- [Delivery phases and launch checks](04-delivery-and-launch.md)
- [Markaz and other supplier product imports](05-supplier-product-import.md)
