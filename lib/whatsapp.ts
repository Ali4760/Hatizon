import { formatPkr, type CartQuote } from "./commerce";

export const defaultWhatsAppNumber = "923488298302";

export interface WhatsAppCustomer {
  name?: string;
  phone?: string;
  city?: string;
  address?: string;
  reference?: string;
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

// Builds the order message and the wa.me link the shopper opens. Amounts come from the server quote.
export function buildWhatsAppMessage(quote: CartQuote, customer: WhatsAppCustomer = {}) {
  const lines = quote.items.map((item, index) =>
    `${index + 1}. ${item.productName}${item.variantName ? ` (${item.variantName})` : ""} x ${item.quantity} = ${formatPkr(item.lineTotal)}`);
  const allFree = quote.items.length > 0 && quote.items.every((item) => item.freeDelivery);
  const delivery = allFree || (quote.city && quote.shipping === 0)
    ? "Free"
    : quote.city ? formatPkr(quote.shipping) : "To be confirmed";
  const details = [
    customer.reference?.trim() && `Order Ref: ${customer.reference.trim()}`,
    customer.name?.trim() && `Name: ${customer.name.trim()}`,
    customer.phone?.trim() && `Phone: ${customer.phone.trim()}`,
    (customer.city?.trim() || quote.city) && `City: ${customer.city?.trim() || quote.city}`,
    customer.address?.trim() && `Address: ${customer.address.trim()}`,
  ].filter(Boolean);
  return [
    customer.reference ? `Hello Hatizon, I placed COD order ${customer.reference}:` : "Hello Hatizon, I would like to ask about this order:", "",
    ...lines, "",
    `Subtotal: ${formatPkr(quote.subtotal)}`,
    ...(quote.discount ? [`Discount: -${formatPkr(quote.discount)}`] : []),
    `Delivery: ${delivery}`,
    `Total: ${formatPkr(quote.total)}`,
    ...(details.length ? ["", ...(details as string[])] : []),
    "", "Please confirm my order for faster delivery.",
  ].join("\n");
}

export function buildWhatsAppUrl(number: string, quote: CartQuote, customer?: WhatsAppCustomer) {
  const phone = digitsOnly(number) || defaultWhatsAppNumber;
  return `https://wa.me/${phone}?text=${encodeURIComponent(buildWhatsAppMessage(quote, customer))}`;
}

export function whatsAppChatUrl(number: string, text = "Hello Hatizon, I have a question.") {
  return `https://wa.me/${digitsOnly(number) || defaultWhatsAppNumber}?text=${encodeURIComponent(text)}`;
}
