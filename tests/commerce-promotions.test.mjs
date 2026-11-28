import test, { before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { databaseSchema } from "../lib/db.ts";
import { saveProduct, getAdminProduct, listProducts, listPublishedCategories } from "../lib/store.ts";
import { quoteCart, placeOrder } from "../lib/order-store.ts";
import { savePromotionSettings } from "../lib/promotions.ts";
import { createAdminSession } from "../lib/admin-auth.ts";
import { GET, PUT } from "../app/api/admin/promotions/route.ts";
import { parseSupplierUpload } from "../lib/supplier-import.ts";

let memory;
let earbuds, cable, protein;
const baseline = { siteDiscountPercent: 5, categoryDiscounts: { Audio: 20, "Gym & Supplements": 15 } };
before(async () => {
  delete process.env.DATABASE_URL;
  process.env.NODE_ENV = "development";
  process.env.HAZITON_DEMO_ADMIN = "1";
  process.env.HAZITON_DEMO_PAYMENTS = "1";
  process.env.HAZITON_DELIVERY_ZONES = JSON.stringify({ Karachi: { price: 18000, estimate: "1–2 days" } });
  delete process.env.HAZITON_OTHER_CITY_DELIVERY;
  memory = await PGlite.create();
  await memory.exec(databaseSchema);
  const adapter = (sql) => ({ query: (text, values) => sql.query(text, values), exec: (text) => sql.exec(text) });
  globalThis.hazitonDatabase = Promise.resolve({ ...adapter(memory), transaction: (run) => memory.transaction((tx) => run(adapter(tx))) });
  await memory.query("INSERT INTO settings(name, value) VALUES ('tracking_secret', $1)", ["test-only-tracking-secret"]);
  const product = (name, category, price, fields = {}) => ({ name, slug: name.toLowerCase().replaceAll(" ", "-"), category,
    description: name, warranty: "Test warranty", status: "published", images: ["/products/earbuds.webp"], specs: {}, searchKeywords: [],
    variants: [{ sku: name.replaceAll(" ", "-").toUpperCase(), name: "Standard", price, stock: 10 }], ...fields });
  earbuds = await saveProduct(product("Test Earbuds", "Audio", 100000, { freeDelivery: true, discountPercent: 10, searchKeywords: ["handsfree"] }));
  cable = await saveProduct(product("Test Cable", "Cables & Charging", 20000));
  protein = await saveProduct(product("Test Protein", "Protein", 50000, { freeDelivery: true }));
  await saveProduct(product("Travel Case", "Travel Accessories", 10000));
});
beforeEach(async () => { await savePromotionSettings(baseline); });
after(async () => { delete globalThis.hazitonDatabase; await memory?.close(); });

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

test("mixed carts retain delivery charges and all-free carts waive them", async () => {
  const mixed = await quoteCart({ items: [{ sku: earbuds.variants[0].sku, quantity: 1 }, { sku: cable.variants[0].sku, quantity: 1 }], city: "Karachi" });
  assert.equal(mixed.subtotal, 120000);
  assert.equal(mixed.discount, 21000);
  assert.equal(mixed.shipping, 18000);
  assert.equal(mixed.total, 117000);
  const free = await quoteCart({ items: [{ sku: earbuds.variants[0].sku, quantity: 1 }, { sku: protein.variants[0].sku, quantity: 1 }], city: "Karachi" });
  assert.equal(free.total, 122500);
  assert.equal(free.shipping, 0);
  await assert.rejects(quoteCart({ items: [{ sku: earbuds.variants[0].sku, quantity: 1 }], city: "Unserved city" }), /Delivery is unavailable/);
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
  const cookie = `haziton_admin=${createAdminSession("local-demo@haziton.invalid", true)}`;
  const crossSite = new Request(url, { method: "PUT", headers: { cookie, origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify(baseline) });
  assert.equal((await PUT(crossSite)).status, 401);
  const invalid = new Request(url, { method: "PUT", headers: { cookie, origin: "http://127.0.0.1:3000", "content-type": "application/json" },
    body: JSON.stringify({ siteDiscountPercent: 100, categoryDiscounts: {} }) });
  assert.equal((await PUT(invalid)).status, 400);
  const valid = new Request(url, { method: "PUT", headers: { cookie, origin: "http://127.0.0.1:3000", "content-type": "application/json" }, body: JSON.stringify(baseline) });
  assert.equal((await PUT(valid)).status, 200);
});

test("published categories and imported search keywords are retained", async () => {
  assert.ok((await listPublishedCategories()).includes("Travel Accessories"));
  const csv = 'Handle,Title,Type,Tags,Variant SKU,Variant Price\nmkz-1,Wireless Earbuds,Audio,"Bluetooth, handsfree",MKZ-100001-1,2500';
  const result = await parseSupplierUpload("markaz.csv", Buffer.from(csv), "markaz");
  assert.equal(result.drafts[0].product.category, "Audio");
  assert.deepEqual(result.drafts[0].product.searchKeywords, ["Bluetooth", "handsfree"]);
});

test("checkout rejects a stale offer and charges the current server amount", async () => {
  const items = [{ sku: cable.variants[0].sku, quantity: 1 }];
  const old = await quoteCart({ items, city: "Karachi" });
  await savePromotionSettings({ siteDiscountPercent: 50, categoryDiscounts: {} });
  const customer = { name: "Test Buyer", email: "test@example.invalid", phone: "03001234567", city: "Karachi", address: "Test address" };
  await assert.rejects(placeOrder({ items, customer, method: "card", quoteFingerprint: old.fingerprint, idempotencyKey: randomUUID() }), /quote changed/);
  const current = await quoteCart({ items, city: "Karachi" });
  const result = await placeOrder({ items, customer, method: "card", quoteFingerprint: current.fingerprint, idempotencyKey: randomUUID(), total: 1 });
  assert.equal(result.order.quote.items[0].unitPrice, 10000);
  assert.equal(result.order.quote.total, 28000);
  assert.equal(result.order.demo, true);
});
