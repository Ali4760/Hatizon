"use client";

import { CheckCircle2, MessageCircle, Minus, Plus, Trash2, Truck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { isValidPakistaniPhone, type CartQuote, type CodOrder } from "@/lib/commerce";
import { CART_QUANTITY_LIMIT, useCart } from "@/components/cart-state";
import { CheckoutBreadcrumb, CommerceNote, CommerceProductImage, EmptyCart, formatPrice, OrderTotals, readDeliveryCity, rememberDeliveryCity } from "@/components/cart-ui";
import { invalidInputClass, readGuestSession, saveGuestSession, saveLocalOrder } from "@/components/order-history";
import { buildWhatsAppUrl, defaultWhatsAppNumber } from "@/lib/whatsapp";

type QuoteResult = { key: string; quote?: CartQuote; error?: string };
type BookingField = "name" | "phone" | "city" | "address";

const FORM_ID = "hatizon-cod-booking";

export function CartPage() {
  const { lines, count, ready, setQuantity, removeItem, removePurchasedItems } = useCart();
  const [result, setResult] = useState<QuoteResult>();
  const [city, setCity] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<BookingField, string>>>({});
  const [shakeTick, setShakeTick] = useState(0);
  const [placedOrder, setPlacedOrder] = useState<CodOrder | null>(null);

  const key = JSON.stringify({ items: lines.map(({ sku, quantity }) => ({ sku, quantity })), city: city.trim() || undefined });
  const hasItems = lines.length > 0;
  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || defaultWhatsAppNumber;

  useEffect(() => {
    setCity(readDeliveryCity());
    const guest = readGuestSession();
    if (guest) {
      setName((current) => current || guest.name);
      setPhone((current) => current || guest.phone);
      return;
    }
    fetch("/api/orders")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (body?.profile) {
          setName((current) => current || body.profile.name || "");
          setPhone((current) => current || body.profile.phone || "");
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!ready || !hasItems) return;

    const controller = new AbortController();
    async function refreshQuote() {
      try {
        const response = await fetch("/api/cart/quote", {
          method: "POST",
          body: key,
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
        });
        const body = await response.json();
        if (controller.signal.aborted) return;
        setResult(response.ok && body.quote
          ? { key, quote: body.quote }
          : { key, error: body.error ?? "Review which items are available before ordering." });
      } catch {
        if (!controller.signal.aborted) setResult({ key, error: "We couldn’t check current prices. Please try again." });
      }
    }

    const timer = window.setTimeout(refreshQuote, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, ready, hasItems]);

  const currentResult = result?.key === key ? result : undefined;
  const quote = currentResult?.quote;
  const estimatedSubtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const changedPrice = quote?.items.some((item) => item.unitPrice !== lines.find((line) => line.sku === item.sku)?.unitPrice);

  function clearFieldError(field: BookingField) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function submitCodOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || submitting) return;

    const nextErrors: Partial<Record<BookingField, string>> = {};
    if (!name.trim()) nextErrors.name = "Enter your full name";
    if (!isValidPakistaniPhone(phone)) nextErrors.phone = "Enter a valid Pakistani mobile number (e.g. 03001234567)";
    if (!city.trim()) nextErrors.city = "Enter your delivery city";
    if (address.trim().length < 5) nextErrors.address = "Enter your complete delivery address";

    const firstInvalid = (["name", "phone", "city", "address"] as BookingField[]).find((field) => nextErrors[field]);
    if (firstInvalid) {
      setFieldErrors(nextErrors);
      setSubmitError(nextErrors[firstInvalid] || "Please check the highlighted delivery details.");
      setShakeTick((tick) => tick + 1);
      document.getElementById(`cod-${firstInvalid}`)?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    setSubmitError("");
    try {
      const existingGuest = readGuestSession();
      const response = await fetch("/api/cod-orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(existingGuest?.token ? { "x-hatizon-guest": existingGuest.token } : {}),
        },
        body: JSON.stringify({
          items: lines.map(({ sku, quantity }) => ({ sku, quantity })),
          customer: { name, phone, city, address, notes },
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.order) {
        const message = body?.error || "Could not place your COD order. Please check your details and try again.";
        const serverErrors: Partial<Record<BookingField, string>> = {};
        if (/mobile|phone/i.test(message)) serverErrors.phone = message;
        else if (/address/i.test(message)) serverErrors.address = message;
        else if (/city/i.test(message)) serverErrors.city = message;
        else if (/name/i.test(message)) serverErrors.name = message;
        setFieldErrors(serverErrors);
        setSubmitError(message);
        setShakeTick((tick) => tick + 1);
        return;
      }
      const order = body.order as CodOrder;
      if (typeof body.guestToken === "string" && body.guestToken) {
        saveGuestSession({
          token: body.guestToken,
          name: order.customer.name,
          phone: order.customer.phone,
        });
      }
      if (order.trackingToken) {
        saveLocalOrder({ reference: order.reference, token: order.trackingToken, total: order.quote.total, createdAt: order.createdAt });
      }
      setPlacedOrder(order);
      removePurchasedItems(order.quote.items.map(({ sku, quantity }) => ({ sku, quantity })));
    } catch {
      setSubmitError("Network error while booking your order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (placedOrder) {
    const whatsappHref = buildWhatsAppUrl(whatsappNumber, placedOrder.quote, {
      reference: placedOrder.reference,
      name: placedOrder.customer.name,
      phone: placedOrder.customer.phone,
      city: placedOrder.customer.city,
      address: placedOrder.customer.address,
    });
    return (
      <main className="commerce-shell">
        <CheckoutBreadcrumb page="Order confirmed" />
        <section className="commerce-panel commerce-progress-panel">
          <span className="commerce-order-status commerce-order-status-success">
            <CheckCircle2 size={17} aria-hidden="true" /> Cash on Delivery booked
          </span>
          <h1>Order {placedOrder.reference}</h1>
          <p>Thank you, {placedOrder.customer.name}. Your Cash on Delivery order has been received.</p>
          <dl className="commerce-status-details">
            <div><dt>Reference</dt><dd><strong>{placedOrder.reference}</strong></dd></div>
            <div><dt>Phone</dt><dd>{placedOrder.customer.phone}</dd></div>
            <div><dt>City</dt><dd>{placedOrder.customer.city}</dd></div>
            <div><dt>Address</dt><dd>{placedOrder.customer.address}</dd></div>
            <div><dt>Total (COD)</dt><dd><strong>{formatPrice(placedOrder.quote.total)}</strong></dd></div>
          </dl>
          <CommerceNote>Ping support on WhatsApp about your order for faster delivery.</CommerceNote>
          <div className="commerce-action-row">
            <Link href="/orders" className="commerce-button commerce-button-primary">
              View my orders
            </Link>
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="commerce-button">
              <MessageCircle size={18} aria-hidden="true" /> Contact WhatsApp
            </a>
            <Link href="/shop" className="commerce-button">Continue shopping</Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="commerce-shell">
      <CheckoutBreadcrumb page="Cart" />
      <header className="commerce-page-heading">
        <h1>Your cart & COD booking</h1>
        {ready && count > 0 && <p>{count} {count === 1 ? "item" : "items"}</p>}
      </header>

      {!ready ? <CommerceNote>Loading your cart…</CommerceNote> : lines.length === 0 ? <EmptyCart /> : (
        <div className="commerce-grid">
          <div className="commerce-left-stack">
            <section className="commerce-panel commerce-lines-panel" aria-label="Cart items">
              <div className="commerce-cart-headers"><span>Product</span><span>Quantity</span><span>Total</span></div>
              <ul className="commerce-lines">
                {lines.map((line) => {
                  const confirmed = quote?.items.find((item) => item.sku === line.sku);
                  const unit = confirmed?.unitPrice ?? line.unitPrice;
                  return (
                    <li className="commerce-cart-line" key={line.sku}>
                      <div className="commerce-line-description">
                        <CommerceProductImage image={confirmed?.image ?? line.image} />
                        <div>
                          <h2>{confirmed?.productName ?? line.name}</h2>
                          <p>{confirmed?.variantName ?? line.variant ?? line.sku}</p>
                          <span>{formatPrice(unit)} each</span>
                        </div>
                      </div>
                      <div className="commerce-quantity" aria-label={`Quantity of ${line.name}`}>
                        <button type="button" aria-label={`Decrease quantity of ${line.name}`} disabled={line.quantity <= 1} onClick={() => setQuantity(line.sku, line.quantity - 1)}><Minus size={16} aria-hidden="true" /></button>
                        <span aria-live="polite">{line.quantity}</span>
                        <button type="button" aria-label={`Increase quantity of ${line.name}`} disabled={line.quantity >= CART_QUANTITY_LIMIT} onClick={() => setQuantity(line.sku, line.quantity + 1)}><Plus size={16} aria-hidden="true" /></button>
                      </div>
                      <div className="commerce-line-actions">
                        <strong>{formatPrice(unit * line.quantity)}</strong>
                        <button type="button" className="commerce-icon-button" onClick={() => removeItem(line.sku)} aria-label={`Remove ${line.name}`}><Trash2 size={16} aria-hidden="true" /></button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Link href="/shop" className="commerce-text-link">Continue shopping</Link>
            </section>

            <section className="commerce-panel" aria-label="Cash on Delivery details">
              <form id={FORM_ID} className="commerce-form" noValidate onSubmit={(event) => void submitCodOrder(event)}>
                <fieldset className="commerce-fields">
                  <legend>Delivery & COD order booking</legend>
                  <div className="commerce-fields-grid">
                    <div className="commerce-field">
                      <label htmlFor="cod-name">Full name *</label>
                      <input id="cod-name" name="name" autoComplete="name" required maxLength={120} className={invalidInputClass(Boolean(fieldErrors.name), shakeTick)} aria-invalid={Boolean(fieldErrors.name)} value={name} onChange={(event) => { setName(event.target.value); clearFieldError("name"); }} placeholder="Your full name" />
                      {fieldErrors.name && <span className="commerce-field-error" role="alert">{fieldErrors.name}</span>}
                    </div>
                    <div className="commerce-field">
                      <label htmlFor="cod-phone">Mobile number *</label>
                      <input id="cod-phone" name="phone" type="tel" autoComplete="tel" required maxLength={30} className={invalidInputClass(Boolean(fieldErrors.phone), shakeTick)} aria-invalid={Boolean(fieldErrors.phone)} value={phone} onChange={(event) => { setPhone(event.target.value); clearFieldError("phone"); }} placeholder="03XX-XXXXXXX" />
                      {fieldErrors.phone && <span className="commerce-field-error" role="alert">{fieldErrors.phone}</span>}
                    </div>
                    <div className="commerce-field">
                      <label htmlFor="cod-city">Delivery city *</label>
                      <input id="cod-city" name="city" autoComplete="address-level2" required maxLength={100} className={invalidInputClass(Boolean(fieldErrors.city), shakeTick)} aria-invalid={Boolean(fieldErrors.city)} value={city} onChange={(event) => { setCity(event.target.value); rememberDeliveryCity(event.target.value); clearFieldError("city"); }} placeholder="Karachi, Lahore, Islamabad…" />
                      {fieldErrors.city && <span className="commerce-field-error" role="alert">{fieldErrors.city}</span>}
                    </div>
                    <div className="commerce-field">
                      <label htmlFor="cod-payment">Payment method</label>
                      <input id="cod-payment" value="Cash on Delivery (COD)" readOnly aria-readonly="true" />
                    </div>
                    <div className="commerce-field commerce-field-wide">
                      <label htmlFor="cod-address">Complete delivery address *</label>
                      <textarea id="cod-address" name="address" autoComplete="street-address" required rows={2} maxLength={350} className={invalidInputClass(Boolean(fieldErrors.address), shakeTick)} aria-invalid={Boolean(fieldErrors.address)} value={address} onChange={(event) => { setAddress(event.target.value); clearFieldError("address"); }} placeholder="House / flat, street, sector or area, landmark" />
                      {fieldErrors.address && <span className="commerce-field-error" role="alert">{fieldErrors.address}</span>}
                    </div>
                    <div className="commerce-field commerce-field-wide">
                      <label htmlFor="cod-notes">Delivery note (optional)</label>
                      <input id="cod-notes" name="notes" maxLength={300} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Preferred call time or instructions" />
                    </div>
                  </div>
                </fieldset>
              </form>
            </section>
          </div>

          <aside className="commerce-panel commerce-summary" aria-label="Order summary">
            <h2>Order summary</h2>
            {quote?.deliveryEstimate && <p className="commerce-delivery-estimate"><Truck size={16} aria-hidden="true" /> {quote.deliveryEstimate}</p>}
            <OrderTotals subtotal={quote?.subtotal ?? estimatedSubtotal} discount={quote?.discount} shipping={quote?.city ? quote.shipping : undefined} tax={quote?.city ? quote.tax : undefined} total={quote?.city ? quote.total : undefined} />
            {changedPrice && <CommerceNote>Your cart reflects current product prices.</CommerceNote>}
            {currentResult?.error && <CommerceNote error>{currentResult.error} <button type="button" className="commerce-inline-button" onClick={() => window.location.reload()}>Refresh cart</button></CommerceNote>}
            {submitError && <CommerceNote error>{submitError}</CommerceNote>}

            <div className="commerce-summary-actions">
              <button type="submit" form={FORM_ID} className="commerce-button commerce-button-primary" disabled={!quote || submitting}>
                {submitting ? "Placing COD order…" : "Place COD Order"}
              </button>
              {quote && (
                <a
                  href={buildWhatsAppUrl(whatsappNumber, quote, { name, phone, city, address })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="commerce-button"
                >
                  <MessageCircle size={18} aria-hidden="true" /> Contact WhatsApp
                </a>
              )}
            </div>
            <p className="commerce-summary-footnote">Ping support on WhatsApp about your order for faster delivery.</p>
          </aside>
        </div>
      )}
    </main>
  );
}
