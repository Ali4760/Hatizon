import { createHash, createHmac, randomUUID } from "node:crypto";
import type {
  AdminOrder, BasketItem, CartQuote, OrderCustomer, OrderStatus, PaymentMethod, PaymentStatus,
  PublicOrder, ShipmentStatus,
} from "./commerce";
import { db, type Sql } from "./db";
import { findCityDelivery, getDeliveryZones, getOtherCityDelivery, isLocalPreview } from "./delivery";
import { asRecord, isUuid, StoreError, textField, wholeNumber } from "./store-errors";
import { getPromotionSettings } from "./promotions";
import { discountPercent, discountedPrice } from "./catalog-policy";

interface CartRow {
  id: string;
  sku: string;
  variant_name: string;
  product_name: string;
  image: string | null;
  price: number;
  available: number;
  category: string;
  discount_percent: number;
  free_delivery: boolean;
}

interface OrderRow {
  id: string;
  reference: string;
  tracking_hash: string;
  request_hash: string;
  customer: OrderCustomer;
  quote: CartQuote;
  status: OrderStatus;
  payment_status: PaymentStatus;
  shipment_status: ShipmentStatus;
  payment_method: PaymentMethod;
  courier: string | null;
  tracking_number: string | null;
  demo: boolean;
  hold_expires_at: Date | string;
  created_at: Date | string;
}

interface AttemptRow {
  id: string;
  provider: string;
  status: PaymentStatus;
  amount: string | number | bigint;
  currency: "PKR";
  provider_reference: string | null;
}

interface InventoryLine {
  variant_id: string;
  quantity: number;
}

const holdMinutes = 15;
const methods = new Set<PaymentMethod>(["card", "easypaisa", "jazzcash"]);

export function getCheckoutModes() {
  const demo = process.env.NODE_ENV !== "production" && isLocalPreview() && process.env.HAZITON_DEMO_PAYMENTS === "1";
  return { demo, live: false };
}

function sha(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function basketItems(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > 30) {
    throw new StoreError("The cart must contain between 1 and 30 items");
  }
  const basket = new Map<string, number>();
  for (const entry of value) {
    const item = asRecord(entry, "An item in the cart is invalid");
    const sku = textField(item.sku, "Product SKU", 80);
    const quantity = wholeNumber(item.quantity, "Quantity", 1, 20);
    const total = (basket.get(sku) ?? 0) + quantity;
    if (total > 20) throw new StoreError("Order up to 20 units of a product variant at a time");
    basket.set(sku, total);
  }
  const items = Array.from(basket.entries(), ([sku, quantity]) => ({ sku, quantity }));
  items.sort((left, right) => left.sku.localeCompare(right.sku, "en"));
  if (items.reduce((sum, item) => sum + item.quantity, 0) > 50) throw new StoreError("Order up to 50 units at a time");
  return items;
}

function requireCityDelivery(city: string) {
  const delivery = findCityDelivery(city, getDeliveryZones(), getOtherCityDelivery());
  if (!delivery) throw new StoreError("Delivery is unavailable for this city. Check the spelling or contact us.", 409);
  return delivery;
}

function normalizeCity(value: unknown, required: boolean) {
  const city = textField(value, "Delivery city", 100, required);
  return city ? requireCityDelivery(city).city : null;
}

async function buildQuote(sql: Sql, items: BasketItem[], city: string | null, lockStock = false) {
  const skus = items.map((item) => item.sku);
  if (lockStock) {
    // Product state and inventory are locked in the same order as catalog edits.
    await sql.query(`
      SELECT p.id FROM products p WHERE p.id IN (SELECT product_id FROM variants WHERE sku = ANY($1::text[]))
      ORDER BY p.id FOR SHARE`, [skus]);
  }
  const { rows } = await sql.query<CartRow>(`
    SELECT v.id, v.sku, v.name AS variant_name, p.name AS product_name, p.images->>0 AS image,
      v.price, v.stock - v.reserved AS available, p.category, p.discount_percent, p.free_delivery
    FROM variants v JOIN products p ON p.id = v.product_id
    WHERE v.sku = ANY($1::text[]) AND NOT v.archived AND p.status = 'published'
    ORDER BY v.id ${lockStock ? "FOR UPDATE OF v" : ""}`, [skus]);
  const catalog = new Map(rows.map((row) => [row.sku, row]));
  const promotions = await getPromotionSettings(sql, lockStock);
  const inventory: InventoryLine[] = [];
  const lines = items.map(({ sku, quantity }) => {
    const variant = catalog.get(sku);
    if (!variant) throw new StoreError(`Item ${sku} is no longer available`, 409);
    if (quantity > variant.available) throw new StoreError(`Available quantity changed for ${variant.product_name}`, 409);
    inventory.push({ variant_id: variant.id, quantity });
    const percent = discountPercent({ category: variant.category, discountPercent: variant.discount_percent }, promotions);
    const unitPrice = discountedPrice(variant.price, percent);
    return {
      sku, quantity, productName: variant.product_name, variantName: variant.variant_name, image: variant.image,
      unitPrice, originalUnitPrice: variant.price, discountPercent: percent,
      freeDelivery: variant.free_delivery, lineTotal: unitPrice * quantity,
    };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.originalUnitPrice * line.quantity, 0);
  const discount = subtotal - lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const delivery = city ? requireCityDelivery(city) : null;
  const shipping = lines.every((line) => line.freeDelivery) ? 0 : delivery?.price ?? 0;
  // Preview catalog prices are final. Live tax settings must be confirmed before gateway activation.
  const tax = 0;
  const currency = "PKR" as const;
  const amounts = { items: lines, subtotal, discount, shipping, tax, total: subtotal - discount + shipping + tax, currency, city, deliveryEstimate: delivery?.estimate };
  const quote: CartQuote = { ...amounts, fingerprint: sha(JSON.stringify(amounts)) };
  return { quote, inventory };
}

function customerInput(value: unknown): OrderCustomer {
  const customer = asRecord(value, "Delivery information is required");
  const phone = textField(customer.phone, "Mobile number", 30).replace(/[()\s-]/g, "");
  const localPhone = phone.replace(/^\+92/, "0");
  if (!/^03\d{9}$/.test(localPhone)) throw new StoreError("Enter a valid Pakistani mobile number");
  const email = textField(customer.email, "Email address", 250).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new StoreError("Enter a valid email address");
  return {
    name: textField(customer.name, "Full name", 120), phone: `+92${localPhone.slice(1)}`, email,
    city: normalizeCity(customer.city, true)!, address: textField(customer.address, "Delivery address", 350),
    postalCode: textField(customer.postalCode, "Postal code", 12, false) || undefined,
  };
}

function orderView(row: OrderRow): PublicOrder {
  return {
    reference: row.reference, status: row.status, paymentStatus: row.payment_status, shipmentStatus: row.shipment_status,
    paymentMethod: row.payment_method, quote: row.quote, createdAt: new Date(row.created_at).toISOString(), demo: row.demo,
    ...(row.courier ? { courier: row.courier } : {}),
    ...(row.tracking_number ? { trackingNumber: row.tracking_number } : {}),
  };
}

async function guestToken(sql: Sql, orderId: string, idempotencyKey: string) {
  const { rows: [secret] } = await sql.query<{ value: string }>("SELECT value FROM settings WHERE name = 'tracking_secret'");
  return createHmac("sha256", secret.value).update(`${orderId}:${idempotencyKey}`).digest("base64url");
}

function trackHash(token: string) {
  if (!/^[a-zA-Z0-9_-]{43}$/.test(token)) throw new StoreError("Order not found", 404);
  return sha(token);
}

function paymentLink(order: OrderRow, token: string) {
  return order.demo && getCheckoutModes().demo && order.payment_status === "pending" ? `/track/${token}?demo=1` : null;
}

async function holdInventory(sql: Sql, orderId: string, inventory: InventoryLine[], record: boolean) {
  for (const line of inventory) {
    const result = await sql.query(`
      UPDATE variants SET reserved = reserved + $1 WHERE id = $2 AND stock - reserved >= $1 RETURNING id`,
    [line.quantity, line.variant_id]);
    if (!result.rows.length) throw new StoreError("An item is no longer available in the requested quantity", 409);
    if (record) await sql.query("INSERT INTO order_inventory(order_id, variant_id, quantity) VALUES($1, $2, $3)",
      [orderId, line.variant_id, line.quantity]);
  }
}

async function consumeInventory(sql: Sql, orderIds: string[], dispatch: boolean) {
  const { rows } = await sql.query<InventoryLine>(`
    SELECT variant_id, sum(quantity)::integer AS quantity FROM order_inventory
    WHERE order_id = ANY($1::uuid[]) GROUP BY variant_id ORDER BY variant_id`, [orderIds]);
  for (const line of rows) {
    await sql.query(`UPDATE variants SET reserved = reserved - $1, stock = stock - $2 WHERE id = $3`,
      [line.quantity, dispatch ? line.quantity : 0, line.variant_id]);
  }
}

async function beginDemoAttempt(sql: Sql, order: OrderRow) {
  await sql.query(`
    INSERT INTO payment_attempts(id, order_id, provider, status, amount, currency)
    VALUES ($1, $2, 'demo', 'pending', $3, 'PKR')`, [randomUUID(), order.id, order.quote.total]);
}

export async function releaseExpiredReservations() {
  const database = await db();
  await database.transaction(async (sql) => {
    const expired = (await sql.query<{ id: string }>(`
      SELECT id FROM orders WHERE payment_status = 'pending' AND demo AND hold_expires_at <= now()
      ORDER BY hold_expires_at, id LIMIT 50 FOR UPDATE SKIP LOCKED`)).rows.map((order) => order.id);
    if (!expired.length) return;
    await consumeInventory(sql, expired, false);
    await sql.query("UPDATE payment_attempts SET status = 'expired' WHERE order_id = ANY($1::uuid[]) AND status = 'pending'", [expired]);
    await sql.query("UPDATE orders SET payment_status = 'expired', status = 'cancelled' WHERE id = ANY($1::uuid[])", [expired]);
  });
}

export async function quoteCart(input: unknown) {
  const data = asRecord(input);
  const items = basketItems(data.items);
  const city = normalizeCity(data.city, false);
  await releaseExpiredReservations();
  return (await buildQuote(await db(), items, city)).quote;
}

export async function placeOrder(input: unknown) {
  if (!getCheckoutModes().demo) throw new StoreError("Online payment is unavailable until a merchant gateway is connected", 503);
  const data = asRecord(input);
  const items = basketItems(data.items);
  const customer = customerInput(data.customer);
  const method = data.method as PaymentMethod;
  if (!methods.has(method)) throw new StoreError("Choose a payment method");
  const quoteFingerprint = textField(data.quoteFingerprint, "Quote reference", 64);
  const idempotencyKey = textField(data.idempotencyKey, "Checkout reference", 36);
  if (!isUuid(idempotencyKey)) throw new StoreError("Checkout reference is invalid");

  const keyHash = sha(idempotencyKey);
  const requestHash = sha(JSON.stringify({ items, customer, method, quoteFingerprint }));
  await releaseExpiredReservations();
  const database = await db();

  return database.transaction(async (sql) => {
    await sql.query("INSERT INTO checkout_keys(idempotency_hash) VALUES ($1) ON CONFLICT DO NOTHING", [keyHash]);
    await sql.query("SELECT idempotency_hash FROM checkout_keys WHERE idempotency_hash = $1 FOR UPDATE", [keyHash]);

    const { rows: [existing] } = await sql.query<OrderRow>("SELECT * FROM orders WHERE idempotency_hash = $1", [keyHash]);
    if (existing) {
      if (existing.request_hash !== requestHash) throw new StoreError("This checkout reference was already used", 409);
      const token = await guestToken(sql, existing.id, idempotencyKey);
      return { order: orderView(existing), token, checkoutUrl: paymentLink(existing, token), reused: true };
    }

    const { quote, inventory } = await buildQuote(sql, items, customer.city, true);
    if (quote.fingerprint !== quoteFingerprint) throw new StoreError("The price or delivery quote changed. Please review the updated total", 409, quote);

    const orderId = randomUUID();
    const reference = `HZ-${orderId.replace(/-/g, "").slice(0, 12).toUpperCase()}`;
    const token = await guestToken(sql, orderId, idempotencyKey);
    const { rows: [order] } = await sql.query<OrderRow>(`
      INSERT INTO orders(id, reference, tracking_hash, idempotency_hash, request_hash, customer, quote, status,
        payment_status, payment_method, demo, hold_expires_at)
      VALUES($1, $2, $3, $4, $5, $6, $7, 'pending', 'pending', $8, true, now() + ($9::int * interval '1 minute'))
      RETURNING *`, [orderId, reference, trackHash(token), keyHash, requestHash,
      JSON.stringify(customer), JSON.stringify(quote), method, holdMinutes]);
    await holdInventory(sql, orderId, inventory, true);
    await beginDemoAttempt(sql, order);
    return { order: orderView(order), token, checkoutUrl: paymentLink(order, token), reused: false };
  });
}

export async function getPublicOrder(token: string) {
  const tokenHash = trackHash(token);
  await releaseExpiredReservations();
  const { rows: [order] } = await (await db()).query<OrderRow>("SELECT * FROM orders WHERE tracking_hash = $1", [tokenHash]);
  if (!order) throw new StoreError("Order not found", 404);
  return orderView(order);
}

interface VerifiedEvent {
  provider: string;
  eventReference: string;
  providerReference: string;
  attemptId: string;
  amount: number;
  currency: "PKR";
  outcome: "paid" | "failed";
}

// Call only after the hosted provider adapter verifies the merchant, signature and final transaction status.
// The local preview creates a synthetic event here without contacting any payment network.
async function applyVerifiedPayment(sql: Sql, order: OrderRow, attempt: AttemptRow, event: VerifiedEvent) {
  if (event.provider !== attempt.provider || event.attemptId !== attempt.id || event.amount !== order.quote.total
    || event.amount !== Number(attempt.amount) || event.currency !== attempt.currency || event.currency !== order.quote.currency) {
    throw new StoreError("The payment evidence does not match the order", 409);
  }
  if (attempt.status !== "pending" || order.payment_status !== "pending") return order;

  const recorded = await sql.query(`
    INSERT INTO payment_events(provider, reference, attempt_id, status) VALUES ($1, $2, $3, $4)
    ON CONFLICT DO NOTHING RETURNING reference`, [event.provider, event.eventReference, event.attemptId, event.outcome]);
  if (!recorded.rows.length) return order;

  await sql.query("UPDATE payment_attempts SET status = $1, provider_reference = $2 WHERE id = $3",
    [event.outcome, event.providerReference, attempt.id]);
  if (event.outcome === "failed") await consumeInventory(sql, [order.id], false);
  const { rows: [updated] } = await sql.query<OrderRow>(`
    UPDATE orders SET payment_status = $1, status = $2 WHERE id = $3 RETURNING *`,
  [event.outcome, event.outcome === "paid" ? "confirmed" : "cancelled", order.id]);
  return updated;
}

export async function simulatePayment(token: string, input: unknown) {
  if (!getCheckoutModes().demo) throw new StoreError("Preview payments are unavailable", 404);
  const tokenHash = trackHash(token);
  const { outcome } = asRecord(input);
  if (outcome !== "paid" && outcome !== "failed" && outcome !== "retry") throw new StoreError("Choose a preview payment action");

  await releaseExpiredReservations();
  const database = await db();
  return database.transaction(async (sql) => {
    const { rows: [order] } = await sql.query<OrderRow>("SELECT * FROM orders WHERE tracking_hash = $1 FOR UPDATE", [tokenHash]);
    if (!order?.demo) throw new StoreError("Order not found", 404);

    if (outcome === "retry") {
      if (order.payment_status === "pending") return { order: orderView(order), checkoutUrl: paymentLink(order, token) };
      if (order.payment_status !== "failed" && order.payment_status !== "expired") {
        throw new StoreError("This order is already paid", 409);
      }
      const { quote, inventory } = await buildQuote(sql, order.quote.items, order.quote.city, true);
      if (quote.fingerprint !== order.quote.fingerprint) throw new StoreError("The price or delivery quote changed. Start a new checkout", 409);
      const { rows: previous } = await sql.query<InventoryLine>("SELECT variant_id, quantity FROM order_inventory WHERE order_id = $1", [order.id]);
      if (inventory.some((line) => !previous.some((item) => item.variant_id === line.variant_id && item.quantity === line.quantity))) {
        throw new StoreError("The cart products changed. Start a new checkout", 409);
      }
      await holdInventory(sql, order.id, inventory, false);
      const { rows: [pending] } = await sql.query<OrderRow>(`
        UPDATE orders SET status = 'pending', payment_status = 'pending', hold_expires_at = now() + ($2::int * interval '1 minute')
        WHERE id = $1 RETURNING *`, [order.id, holdMinutes]);
      await beginDemoAttempt(sql, pending);
      return { order: orderView(pending), checkoutUrl: paymentLink(pending, token) };
    }

    if (order.payment_status !== "pending") return { order: orderView(order), checkoutUrl: null };
    if (new Date(order.hold_expires_at).getTime() <= Date.now()) throw new StoreError("The payment hold expired. Refresh the order and try again", 409);
    const { rows: [attempt] } = await sql.query<AttemptRow>(`
      SELECT id, provider, status, amount, currency, provider_reference FROM payment_attempts
      WHERE order_id = $1 AND status = 'pending' FOR UPDATE`, [order.id]);
    if (!attempt || attempt.provider !== "demo") throw new StoreError("No preview payment is pending", 409);
    const updated = await applyVerifiedPayment(sql, order, attempt, {
      provider: "demo", eventReference: `${attempt.id}:${outcome}`, providerReference: `DEMO-${attempt.id}`,
      attemptId: attempt.id, amount: order.quote.total, currency: "PKR", outcome,
    });
    return { order: orderView(updated), checkoutUrl: null };
  });
}

interface AdminOrderRow extends OrderRow {
  attempt_count: number;
  provider_reference: string | null;
}

async function readAdminOrders(sql: Sql, id?: string) {
  const { rows } = await sql.query<AdminOrderRow>(`
    SELECT o.*,
      (SELECT count(*)::integer FROM payment_attempts WHERE order_id = o.id) AS attempt_count,
      (SELECT provider_reference FROM payment_attempts WHERE order_id = o.id ORDER BY created_at DESC, id DESC LIMIT 1) AS provider_reference
    FROM orders o WHERE ($1::uuid IS NULL OR o.id = $1)
    ORDER BY o.created_at DESC LIMIT 200`, [id ?? null]);
  return rows.map((row): AdminOrder => ({
    ...orderView(row), id: row.id, customer: row.customer, paymentAttempts: row.attempt_count,
    providerReference: row.provider_reference ?? undefined,
    settlementStatus: row.demo ? "not_applicable" : "unreconciled",
  }));
}

export async function listAdminOrders() {
  await releaseExpiredReservations();
  return readAdminOrders(await db());
}

export async function getAdminOrder(id: string) {
  if (!isUuid(id)) throw new StoreError("Order not found", 404);
  await releaseExpiredReservations();
  const [order] = await readAdminOrders(await db(), id);
  if (!order) throw new StoreError("Order not found", 404);
  return order;
}

const shipmentTransitions: Record<ShipmentStatus, ShipmentStatus[]> = {
  unfulfilled: ["packing", "shipped"], packing: ["shipped"], shipped: ["delivered", "returned"],
  delivered: ["returned"], returned: [],
};

export async function updateShipment(id: string, input: unknown) {
  if (!isUuid(id)) throw new StoreError("Order not found", 404);
  const payload = asRecord(input);
  const requested = textField(payload.shipmentStatus, "Shipment status", 30) as ShipmentStatus;
  const trackingNumber = textField(payload.trackingNumber, "Tracking number", 150, false);
  const courier = textField(payload.courier, "Courier", 100, false);
  const database = await db();

  return database.transaction(async (sql) => {
    const { rows: [order] } = await sql.query<OrderRow>("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [id]);
    if (!order) throw new StoreError("Order not found", 404);
    if (order.payment_status !== "paid") throw new StoreError("Only verified paid orders can be fulfilled", 409);
    if (requested !== order.shipment_status && !shipmentTransitions[order.shipment_status].includes(requested)) {
      throw new StoreError("This shipment status does not follow the current status", 409);
    }
    if (requested === "shipped" && (!(trackingNumber || order.tracking_number) || !(courier || order.courier))) {
      throw new StoreError("Add the courier and tracking number before dispatching");
    }
    if (requested === "shipped" && requested !== order.shipment_status) await consumeInventory(sql, [id], true);
    await sql.query(`
      UPDATE orders SET shipment_status = $1, tracking_number = COALESCE($2, tracking_number), courier = COALESCE($3, courier)
      WHERE id = $4`, [requested, trackingNumber || null, courier || null, id]);
    await sql.query("INSERT INTO audit_log(id, action, subject_id, summary) VALUES ($1, 'shipment_updated', $2, $3)",
      [randomUUID(), id, JSON.stringify({ previous: order.shipment_status, status: requested })]);
    const [updated] = await readAdminOrders(sql, id);
    return updated;
  });
}
