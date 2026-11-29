import { createHash } from "node:crypto";
import type { BasketItem, CartQuote } from "./commerce";
import { findCityDelivery, getDeliveryZones, getOtherCityDelivery } from "./delivery";
import { listProducts } from "./store";
import { asRecord, StoreError, textField, wholeNumber } from "./store-errors";

function basketItems(value: unknown): BasketItem[] {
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

// Prices always come from the catalog on the server, so the cart total cannot be edited in the browser.
// Delivery is only priced when the city has a configured rate. Otherwise it is confirmed on WhatsApp.
export async function quoteCart(input: unknown): Promise<CartQuote> {
  const data = asRecord(input);
  const items = basketItems(data.items);
  const cityText = textField(data.city, "Delivery city", 100, false);

  const bySku = new Map<string, { productName: string; image: string | null; freeDelivery: boolean; variant: Awaited<ReturnType<typeof listProducts>>[number]["variants"][number] }>();
  for (const product of await listProducts()) {
    for (const variant of product.variants) {
      bySku.set(variant.sku, { productName: product.name, image: product.images[0] ?? null, freeDelivery: Boolean(product.freeDelivery), variant });
    }
  }

  const lines = items.map(({ sku, quantity }) => {
    const entry = bySku.get(sku);
    if (!entry) throw new StoreError(`Item ${sku} is no longer available`, 409);
    if (quantity > entry.variant.stock) throw new StoreError(`Available quantity changed for ${entry.productName}`, 409);
    const original = entry.variant.originalPrice ?? entry.variant.price;
    return {
      sku, quantity, productName: entry.productName, variantName: entry.variant.name, image: entry.image,
      unitPrice: entry.variant.price, originalUnitPrice: original, discountPercent: entry.variant.discountPercent ?? 0,
      freeDelivery: entry.freeDelivery, lineTotal: entry.variant.price * quantity,
    };
  });

  const delivery = cityText ? findCityDelivery(cityText, getDeliveryZones(), getOtherCityDelivery()) : undefined;
  const subtotal = lines.reduce((sum, line) => sum + line.originalUnitPrice * line.quantity, 0);
  const discount = subtotal - lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const shipping = lines.every((line) => line.freeDelivery) ? 0 : delivery?.price ?? 0;
  const amounts = {
    items: lines, subtotal, discount, shipping, tax: 0, total: subtotal - discount + shipping, currency: "PKR" as const,
    city: delivery?.city ?? null, deliveryEstimate: delivery?.estimate,
  };
  return { ...amounts, fingerprint: createHash("sha256").update(JSON.stringify(amounts)).digest("hex") };
}
