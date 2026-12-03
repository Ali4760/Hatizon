import { randomBytes, randomUUID } from "node:crypto";
import { catalogBackend } from "./catalog-db";
import {
  normalizeOrderStatus,
  ORDER_STATUS_LIST,
  type CodCustomer,
  type CodOrder,
  type CodOrderStatus,
  type PublicTrackOrder,
} from "./commerce";
import { quoteCart } from "./quote";
import { asRecord, isUuid, StoreError, textField } from "./store-errors";

const validStatuses = new Set<string>([...ORDER_STATUS_LIST, "pending", "confirmed", "shipped"]);

export function normalizePakistaniPhone(raw: unknown): string {
  const digits = textField(raw, "Mobile number", 30).replace(/[()\s-]/g, "");
  const local = digits.replace(/^\+92/, "0");
  if (!/^03\d{9}$/.test(local)) {
    throw new StoreError("Enter a valid Pakistani mobile number (e.g. 03001234567)");
  }
  return `+92${local.slice(1)}`;
}

function validateCustomer(input: unknown): CodCustomer {
  const customer = asRecord(input, "Delivery details are required");
  const name = textField(customer.name, "Full name", 120);
  const phone = normalizePakistaniPhone(customer.phone);
  const city = textField(customer.city, "City", 100);
  const address = textField(customer.address, "Delivery address", 350);
  if (address.length < 5) throw new StoreError("Enter your complete delivery address");
  const notes = textField(customer.notes, "Order note", 300, false) || undefined;
  return { name, phone, city, address, notes };
}

function publicView(order: CodOrder): PublicTrackOrder {
  return {
    reference: order.reference,
    trackingToken: order.trackingToken || "",
    status: normalizeOrderStatus(order.status),
    customerName: order.customer.name,
    city: order.customer.city,
    ...(order.courier ? { courier: order.courier } : {}),
    ...(order.trackingNumber ? { trackingNumber: order.trackingNumber } : {}),
    quote: order.quote,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export async function placeCodOrder(input: unknown, existingCustomerId?: string): Promise<CodOrder> {
  const data = asRecord(input);
  const customer = validateCustomer(data.customer);
  const quote = await quoteCart({ items: data.items, city: customer.city });
  const now = new Date().toISOString();
  const customerId = existingCustomerId && /^guest_[a-zA-Z0-9_-]{8,72}$/.test(existingCustomerId)
    ? existingCustomerId
    : `guest_${randomUUID()}`;
  const order: CodOrder = {
    id: randomUUID(),
    reference: `HTZ-${randomBytes(3).toString("hex").toUpperCase()}`,
    trackingToken: randomBytes(18).toString("base64url"),
    customerId,
    customer,
    quote,
    status: "in_process",
    createdAt: now,
    updatedAt: now,
  };
  await (await catalogBackend()).putOrder(order);
  return order;
}

export async function listOrdersForGuest(customerId: string): Promise<PublicTrackOrder[]> {
  if (!/^guest_[a-zA-Z0-9_-]{8,72}$/.test(customerId)) return [];
  const orders = await (await catalogBackend()).listOrdersByCustomerId(customerId);
  return orders.map(publicView);
}

export async function getPublicOrderByToken(token: string): Promise<PublicTrackOrder | null> {
  if (!/^[a-zA-Z0-9_-]{16,64}$/.test(token)) return null;
  const order = await (await catalogBackend()).getOrderByToken(token);
  return order ? publicView(order) : null;
}

export async function lookupPublicOrder(input: unknown): Promise<PublicTrackOrder> {
  const data = asRecord(input, "Enter your order reference and mobile number");
  const reference = textField(data.reference, "Order reference", 32).toUpperCase();
  if (!/^HTZ-[A-F0-9]{6,12}$/.test(reference)) throw new StoreError("Enter a valid order reference (e.g. HTZ-3F8A12)");
  const phone = normalizePakistaniPhone(data.phone);
  const backend = await catalogBackend();
  const order = await backend.findOrderByReference(reference);
  if (!order || order.customer.phone !== phone) {
    throw new StoreError("No order matched that reference and mobile number.", 404);
  }
  if (!order.trackingToken) {
    order.trackingToken = randomBytes(18).toString("base64url");
    await backend.putOrder(order);
  }
  return publicView(order);
}

export async function listCodOrders(): Promise<CodOrder[]> {
  const orders = await (await catalogBackend()).listOrders();
  return orders.map((order) => ({ ...order, status: normalizeOrderStatus(order.status) }));
}

export async function updateCodOrderStatus(id: string, input: unknown): Promise<CodOrder> {
  if (!isUuid(id)) throw new StoreError("Order not found", 404);
  const data = asRecord(input);
  const backend = await catalogBackend();
  const existing = await backend.getOrder(id);
  if (!existing) throw new StoreError("Order not found", 404);

  let status: CodOrderStatus = normalizeOrderStatus(existing.status);
  if (data.status !== undefined) {
    const raw = typeof data.status === "string" ? data.status.trim().toLowerCase() : "";
    if (!validStatuses.has(raw)) throw new StoreError("Choose a valid order status");
    status = normalizeOrderStatus(raw);
  }

  const courier = data.courier !== undefined ? textField(data.courier, "Courier", 80, false) || undefined : existing.courier;
  const trackingNumber = data.trackingNumber !== undefined
    ? textField(data.trackingNumber, "Tracking number", 120, false) || undefined
    : existing.trackingNumber;

  const updated: CodOrder = {
    ...existing,
    status,
    ...(courier ? { courier } : { courier: undefined }),
    ...(trackingNumber ? { trackingNumber } : { trackingNumber: undefined }),
    updatedAt: new Date().toISOString(),
  };
  await backend.putOrder(updated);
  return updated;
}

export async function deleteCodOrder(id: string) {
  if (!isUuid(id)) throw new StoreError("Order not found", 404);
  const backend = await catalogBackend();
  const existing = await backend.getOrder(id);
  if (!existing) throw new StoreError("Order not found", 404);
  await backend.removeOrder(id);
  return { id };
}
