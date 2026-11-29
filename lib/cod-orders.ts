import { randomBytes, randomUUID } from "node:crypto";
import { catalogBackend } from "./catalog-db";
import type { CodCustomer, CodOrder, CodOrderStatus } from "./commerce";
import { quoteCart } from "./quote";
import { asRecord, isUuid, StoreError, textField } from "./store-errors";

const validStatuses = new Set<CodOrderStatus>(["pending", "confirmed", "shipped", "delivered", "cancelled"]);

function validateCustomer(input: unknown): CodCustomer {
  const customer = asRecord(input, "Delivery details are required");
  const name = textField(customer.name, "Full name", 120);
  const rawPhone = textField(customer.phone, "Mobile number", 30).replace(/[()\s-]/g, "");
  const localPhone = rawPhone.replace(/^\+92/, "0");
  if (!/^03\d{9}$/.test(localPhone)) {
    throw new StoreError("Enter a valid Pakistani mobile number (e.g. 03001234567)");
  }
  const city = textField(customer.city, "City", 100);
  const address = textField(customer.address, "Delivery address", 350);
  if (address.length < 5) throw new StoreError("Enter your complete delivery address");
  const notes = textField(customer.notes, "Order note", 300, false) || undefined;
  return { name, phone: `+92${localPhone.slice(1)}`, city, address, notes };
}

export async function placeCodOrder(input: unknown): Promise<CodOrder> {
  const data = asRecord(input);
  const customer = validateCustomer(data.customer);
  const quote = await quoteCart({ items: data.items, city: customer.city });
  const now = new Date().toISOString();
  const order: CodOrder = {
    id: randomUUID(),
    reference: `HTZ-${randomBytes(3).toString("hex").toUpperCase()}`,
    customer,
    quote,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };
  await (await catalogBackend()).putOrder(order);
  return order;
}

export async function listCodOrders(): Promise<CodOrder[]> {
  return (await catalogBackend()).listOrders();
}

export async function updateCodOrderStatus(id: string, input: unknown): Promise<CodOrder> {
  if (!isUuid(id)) throw new StoreError("Order not found", 404);
  const data = asRecord(input);
  const status = data.status as CodOrderStatus;
  if (!validStatuses.has(status)) throw new StoreError("Choose a valid order status");
  const backend = await catalogBackend();
  const existing = await backend.getOrder(id);
  if (!existing) throw new StoreError("Order not found", 404);
  const updated: CodOrder = { ...existing, status, updatedAt: new Date().toISOString() };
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
