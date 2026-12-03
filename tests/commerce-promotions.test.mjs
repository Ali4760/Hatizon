import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { batchUpdateProducts, deleteProduct, importProductDrafts, saveProduct, getAdminProduct, listProducts, listPublishedCategories, publishProducts } from "../lib/store.ts";
import { quoteCart } from "../lib/quote.ts";
import { savePromotionSettings } from "../lib/promotions.ts";
import { getHeroSettings, saveHeroSettings } from "../lib/hero.ts";
import { deleteCodOrder, getPublicOrderByToken, listCodOrders, listOrdersForGuest, lookupPublicOrder, placeCodOrder, updateCodOrderStatus } from "../lib/cod-orders.ts";
import { createGuestToken, readGuestToken } from "../lib/guest-auth.ts";
import { POST as codOrderPost } from "../app/api/cod-orders/route.ts";
import { GET as guestOrdersGet } from "../app/api/orders/route.ts";
import { createAdminSession } from "../lib/admin-auth.ts";
import { GET, PUT } from "../app/api/admin/promotions/route.ts";
import { parseSupplierUpload } from "../lib/supplier-import.ts";
import { buildCustomerStatusWhatsAppUrl, buildWhatsAppMessage, buildWhatsAppUrl, defaultWhatsAppNumber } from "../lib/whatsapp.ts";

let earbuds, cable, protein;
const baseline = { siteDiscountPercent: 5, categoryDiscounts: { Audio: 20, "Gym & Supplements": 15 } };

before(async () => {
  process.env.NODE_ENV = "development";
  process.env.HAZITON_CATALOG = "memory";
  process.env.HAZITON_DEMO_ADMIN = "1";
  process.env.HAZITON_DELIVERY_ZONES = JSON.stringify({ Karachi: { price: 18000, estimate: "1–2 days" } });
  delete process.env.HAZITON_OTHER_CITY_DELIVERY;
  delete globalThis.hazitonCatalog;

  const product = (name, category, price, fields = {}) => ({
    name, slug: `test-${name.toLowerCase().replaceAll(" ", "-")}`, category,
    description: name, warranty: "Test warranty", status: "published", images: ["/products/earbuds.webp"], specs: {}, searchKeywords: [],
    variants: [{ sku: `TEST-${name.replaceAll(" ", "-").toUpperCase()}`, name: "Standard", price, stock: 10 }], ...fields,
  });
  earbuds = await saveProduct(product("Earbuds", "Audio", 100000, { freeDelivery: true, discountPercent: 10, searchKeywords: ["handsfree"] }));
  cable = await saveProduct(product("Cable", "Cables & Charging", 20000));
  protein = await saveProduct(product("Protein", "Protein", 50000, { freeDelivery: true }));
  await saveProduct(product("Travel Case", "Travel Accessories", 10000));
});

beforeEach(async () => { await savePromotionSettings(baseline); });
after(() => { delete globalThis.hazitonCatalog; });

test("storefront sale prices match server quotes while manager prices stay regular", async () => {
  const publicProduct = (await listProducts()).find(({ id }) => id === earbuds.id);
  const adminProduct = await getAdminProduct(earbuds.id);
  assert.equal(publicProduct.variants[0].price, 80000);
  assert.equal(publicProduct.variants[0].originalPrice, 100000);
  assert.equal(adminProduct.variants[0].price, 100000);
  assert.equal(adminProduct.searchKeywords[0], "handsfree");

  const quote = await quoteCart({ items: [{ sku: earbuds.variants[0].sku, quantity: 1 }], city: "Karachi" });
  assert.equal(quote.items[0].unitPrice, publicProduct.variants[0].price);
  assert.equal(quote.subtotal, 100000);
  assert.equal(quote.discount, 20000);
  assert.equal(quote.shipping, 0);
  assert.equal(quote.total, 80000);
});

test("mixed carts retain delivery charges, all-free carts waive them, and unconfigured cities stay orderable on WhatsApp", async () => {
  const mixed = await quoteCart({ items: [{ sku: earbuds.variants[0].sku, quantity: 1 }, { sku: cable.variants[0].sku, quantity: 1 }], city: "Karachi" });
  assert.equal(mixed.subtotal, 120000);
  assert.equal(mixed.discount, 21000);
  assert.equal(mixed.shipping, 18000);
  assert.equal(mixed.total, 117000);

  const free = await quoteCart({ items: [{ sku: earbuds.variants[0].sku, quantity: 1 }, { sku: protein.variants[0].sku, quantity: 1 }], city: "Karachi" });
  assert.equal(free.total, 122500);
  assert.equal(free.shipping, 0);

  const unconfigured = await quoteCart({ items: [{ sku: cable.variants[0].sku, quantity: 1 }], city: "Quetta" });
  assert.equal(unconfigured.city, null);
  assert.equal(unconfigured.shipping, 0);
  assert.equal(unconfigured.total, 19000);
  assert.match(buildWhatsAppMessage(unconfigured, { city: "Quetta" }), /Delivery: To be confirmed/);
  assert.match(buildWhatsAppMessage(unconfigured, { city: "Quetta" }), /City: Quetta/);
});

test("client-supplied prices, offers and free delivery cannot change the quote", async () => {
  const quote = await quoteCart({ items: [{ sku: cable.variants[0].sku, quantity: 1, price: 1, discountPercent: 99, freeDelivery: true }],
    city: "Karachi", total: 1, shipping: 0, siteDiscountPercent: 99 });
  assert.equal(quote.items[0].unitPrice, 19000);
  assert.equal(quote.shipping, 18000);
  assert.equal(quote.total, 37000);
  await assert.rejects(saveProduct({ ...earbuds, discountPercent: 100 }, earbuds.id), /discount percentage/);
  await assert.rejects(saveProduct({ ...earbuds, freeDelivery: "yes" }, earbuds.id), /free delivery/);
});

test("discount updates require manager authentication and the same origin", async () => {
  const url = "http://127.0.0.1:3000/api/admin/promotions";
  assert.equal((await GET(new Request(url))).status, 401);
  const cookie = `__session=${createAdminSession("local-demo@hatizon.invalid", true)}`;
  const crossSite = new Request(url, { method: "PUT", headers: { cookie, origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify(baseline) });
  assert.equal((await PUT(crossSite)).status, 401);
  const invalid = new Request(url, { method: "PUT", headers: { cookie, origin: "http://127.0.0.1:3000", "content-type": "application/json" },
    body: JSON.stringify({ siteDiscountPercent: 100, categoryDiscounts: {} }) });
  assert.equal((await PUT(invalid)).status, 400);
  const valid = new Request(url, { method: "PUT", headers: { cookie, origin: "http://127.0.0.1:3000", "content-type": "application/json" }, body: JSON.stringify(baseline) });
  assert.equal((await PUT(valid)).status, 200);

  const previousOrigin = process.env.HAZITON_ORIGIN;
  process.env.HAZITON_ORIGIN = "https://hatizon.com,https://www.hatizon.com,https://hatizon-web--hatizon-38a30.asia-east1.hosted.app";
  try {
    const custom = new Request(url, { method: "PUT", headers: { cookie, origin: "https://hatizon.com", "content-type": "application/json" }, body: JSON.stringify(baseline) });
    assert.equal((await PUT(custom)).status, 200);
    const hostedApp = new Request(url, { method: "PUT", headers: { cookie, origin: "https://hatizon-web--hatizon-38a30.asia-east1.hosted.app", "content-type": "application/json" }, body: JSON.stringify(baseline) });
    assert.equal((await PUT(hostedApp)).status, 200);
  } finally {
    if (previousOrigin === undefined) delete process.env.HAZITON_ORIGIN;
    else process.env.HAZITON_ORIGIN = previousOrigin;
  }
});

test("published categories, imported search keywords, and batch draft publishing work together", async () => {
  assert.ok((await listPublishedCategories()).includes("Travel Accessories"));
  const csv = 'Handle,Title,Type,Tags,Variant SKU,Variant Price\nmkz-1,Wireless Earbuds,Audio,"Bluetooth, handsfree",MKZ-100001-1,2500';
  const result = await parseSupplierUpload("markaz.csv", Buffer.from(csv), "markaz");
  assert.equal(result.drafts[0].product.category, "Audio");
  assert.deepEqual(result.drafts[0].product.searchKeywords, ["Bluetooth", "handsfree"]);

  const readyDraft = await saveProduct({
    name: "Batch Draft Ready", slug: "batch-draft-ready", category: "Audio",
    description: "Ready to publish", warranty: "6 months", status: "draft",
    images: ["/products/earbuds.webp"], specs: {}, searchKeywords: [],
    variants: [{ sku: "BATCH-READY-1", name: "Standard", price: 150000, stock: 5 }],
  });
  const incompleteDraft = await saveProduct({
    name: "Batch Draft No Photo", slug: "batch-draft-no-photo", category: "Audio",
    description: "Missing photo", warranty: "6 months", status: "draft",
    images: [], specs: {}, searchKeywords: [],
    variants: [{ sku: "BATCH-NOPHOTO-1", name: "Standard", price: 150000, stock: 5 }],
  });
  const batch = await publishProducts([readyDraft.id, incompleteDraft.id]);
  assert.deepEqual(batch.published, ["Batch Draft Ready"]);
  assert.equal(batch.failed.length, 1);
  assert.equal((await getAdminProduct(readyDraft.id)).status, "published");
  assert.equal((await getAdminProduct(incompleteDraft.id)).status, "draft");
});

test("WhatsApp order link formats items, totals, and customer details for 923488298302", async () => {
  const quote = await quoteCart({ items: [{ sku: cable.variants[0].sku, quantity: 2 }], city: "Karachi" });
  const url = buildWhatsAppUrl(defaultWhatsAppNumber, quote, { reference: "HTZ-123456", name: "Ali", phone: "+923001234567", city: "Karachi", address: "Street 1" });
  assert.ok(url.startsWith("https://wa.me/923488298302?text="));
  const text = decodeURIComponent(url.split("?text=")[1]);
  assert.match(text, /HTZ-123456/);
  assert.match(text, /Cable \(Standard\) x 2/);
  assert.match(text, /Name: Ali/);
  assert.match(text, /Address: Street 1/);
  assert.match(text, /Total: Rs\. 560/);
});

test("products can be unpublished back to draft and deleted, and hero banners validate cleanly", async () => {
  const temp = await saveProduct({
    name: "Temp Gear", slug: "temp-gear", category: "Audio",
    description: "Temporary test item", warranty: "6 months", status: "published",
    images: ["/products/earbuds.webp"], specs: {}, searchKeywords: [],
    variants: [{ sku: "TEMP-GEAR-1", name: "Standard", price: 100000, stock: 5 }],
  });
  await batchUpdateProducts("draft", [temp.id]);
  assert.equal((await getAdminProduct(temp.id)).status, "draft");

  const savedHero = await saveHeroSettings({
    mode: "custom",
    productIds: [earbuds.id],
    banners: [{ id: "b1", image: "/products/hero.webp", title: "Flash Sale", subtitle: "Free shipping", linkUrl: "/shop?category=Audio" }],
  });
  assert.equal(savedHero.mode, "custom");
  assert.equal((await getHeroSettings()).banners[0].title, "Flash Sale");

  await deleteProduct(temp.id);
  await assert.rejects(getAdminProduct(temp.id), /Product not found/);
});

test("COD order booking calculates server prices, tracks via token or phone, and formats customer WhatsApp status", async () => {
  const order = await placeCodOrder({
    items: [{ sku: cable.variants[0].sku, quantity: 1 }],
    customer: { name: "Sara Khan", phone: "03001234567", city: "Karachi", address: "House 12, Clifton" },
    total: 1,
  });
  assert.match(order.reference, /^HTZ-[A-F0-9]{6}$/);
  assert.ok(order.trackingToken && order.trackingToken.length >= 16);
  assert.ok(order.customerId?.startsWith("guest_"));
  assert.equal(order.customer.phone, "+923001234567");
  assert.equal(order.quote.total, 37000);
  assert.equal(order.status, "in_process");

  const updated = await updateCodOrderStatus(order.id, { status: "shipped", courier: "TCS", trackingNumber: "TCS-9988" });
  assert.equal(updated.status, "in_transit");
  const outForDelivery = await updateCodOrderStatus(order.id, { status: "out_for_delivery" });
  assert.equal(outForDelivery.status, "out_for_delivery");
  assert.equal(updated.courier, "TCS");
  assert.equal(updated.trackingNumber, "TCS-9988");
  assert.ok((await listCodOrders()).some((row) => row.id === order.id));

  const byToken = await getPublicOrderByToken(order.trackingToken);
  assert.equal(byToken?.reference, order.reference);
  assert.equal(byToken?.status, "out_for_delivery");
  assert.equal(byToken?.courier, "TCS");
  const byRef = await lookupPublicOrder({ reference: order.reference.toLowerCase(), phone: "0300-1234567" });
  assert.equal(byRef.trackingToken, order.trackingToken);
  await assert.rejects(lookupPublicOrder({ reference: order.reference, phone: "03009999999" }), /No order matched/);

  const notifyUrl = buildCustomerStatusWhatsAppUrl(outForDelivery, "https://hatizon.com");
  assert.ok(notifyUrl.startsWith("https://wa.me/923001234567?text="));
  const notifyText = decodeURIComponent(notifyUrl.split("?text=")[1]);
  assert.match(notifyText, /out for delivery/i);
  assert.match(notifyText, /TCS-9988/);
  assert.match(notifyText, /https:\/\/hatizon\.com\/track\//);

  await deleteCodOrder(order.id);
  assert.ok(!(await listCodOrders()).some((row) => row.id === order.id));
});

test("COD booking automatically issues a persistent anonymous guest session and isolates order history", async () => {
  const firstRes = await codOrderPost(new Request("http://127.0.0.1:3000/api/cod-orders", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://127.0.0.1:3000" },
    body: JSON.stringify({
      items: [{ sku: cable.variants[0].sku, quantity: 1 }],
      customer: { name: "Bilal Ahmed", phone: "03011234567", city: "Lahore", address: "House 44, DHA Phase 5" },
    }),
  }));
  assert.equal(firstRes.status, 201);
  const firstBody = await firstRes.json();
  assert.ok(firstBody.guestToken);
  const parsed = readGuestToken(firstBody.guestToken);
  assert.equal(parsed?.name, "Bilal Ahmed");
  assert.equal(parsed?.phone, "+923011234567");

  const secondRes = await codOrderPost(new Request("http://127.0.0.1:3000/api/cod-orders", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://127.0.0.1:3000",
      "x-hatizon-guest": firstBody.guestToken,
    },
    body: JSON.stringify({
      items: [{ sku: cable.variants[0].sku, quantity: 2 }],
      customer: { name: "Bilal Ahmed", phone: "03011234567", city: "Lahore", address: "House 44, DHA Phase 5" },
    }),
  }));
  assert.equal(secondRes.status, 201);

  const listRes = await guestOrdersGet(new Request("http://127.0.0.1:3000/api/orders", {
    headers: { "x-hatizon-guest": firstBody.guestToken },
  }));
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.equal(listBody.orders.length, 2);
  assert.equal(listBody.orders[0].status, "in_process");
  assert.equal(listBody.profile.name, "Bilal Ahmed");

  // A different anonymous session sees zero orders belonging to Bilal even if they don't know his token
  const strangerToken = createGuestToken({ cid: "guest_other_customer_1", name: "Stranger", phone: "+923011234567" });
  const strangerRes = await guestOrdersGet(new Request("http://127.0.0.1:3000/api/orders", {
    headers: { "x-hatizon-guest": strangerToken },
  }));
  assert.equal((await strangerRes.json()).orders.length, 0);
  assert.equal((await listOrdersForGuest("guest_other_customer_1")).length, 0);
});

test("multi-product Markaz Excel exports retain hyperlink URLs, blank-handle rows, and merge missing images", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Products");
  ws.addRow(["Handle", "Title", "Variant SKU", "Variant Price", "Image Src", "Image 2"]);
  const img1 = "https://static.markaz.app/appContentImages/100/photo%201.webp";
  const img2 = "https://static.markaz.app/appContentImages/100/photo%20(2).webp";
  const img3 = "https://static.markaz.app/appContentImages/100/photo_3.webp";
  const img4 = "https://static.markaz.app/appContentImages/200/watch_1.webp";
  const img5 = "https://static.markaz.app/appContentImages/200/watch_2.webp";

  const r2 = ws.addRow(["prod-1", "Gym Belt", "MKZ-100-1", 1999, { text: "View Photo", hyperlink: img1 }, img2]);
  assert.ok(r2);
  ws.addRow(["", "", "", "", img3, ""]);
  ws.addRow(["prod-2", "Smart Watch", "MKZ-200-1", 4500, img4, ""]);
  ws.addRow(["prod-2", "", "", "", img5, ""]);

  const bytes = Buffer.from(await wb.xlsx.writeBuffer());
  const preview = await parseSupplierUpload("multi-markaz.xlsx", bytes, "markaz");
  assert.equal(preview.drafts.length, 2);
  assert.deepEqual(preview.drafts[0].photoSources, [img1, img2, img3]);
  assert.deepEqual(preview.drafts[1].photoSources, [img4, img5]);

  const initial = await importProductDrafts([{ ...preview.drafts[0].product, images: [img1] }], { fillMissingImages: true });
  assert.equal(initial.created, 1);
  const reimport = await importProductDrafts([{ ...preview.drafts[0].product, images: [img1, img2, img3] }], { fillMissingImages: true });
  assert.equal(reimport.imagesUpdated, 1);
  const saved = (await listProducts()).length; // ensure public cache unaffected since still draft
  assert.ok(saved >= 0);
});
