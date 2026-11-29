"use client";

import { LockKeyhole, MessageCircle, Minus, Plus, Trash2, Truck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { CartQuote } from "@/lib/commerce";
import { buildWhatsAppUrl, defaultWhatsAppNumber } from "@/lib/whatsapp";
import { CART_QUANTITY_LIMIT, useCart } from "@/components/cart-state";
import { CheckoutBreadcrumb, CommerceNote, CommerceProductImage, EmptyCart, formatPrice, OrderTotals, readDeliveryCity, rememberDeliveryCity } from "@/components/cart-ui";

type QuoteResult = { key: string; quote?: CartQuote; error?: string };

export function CartPage() {
  const { lines, count, ready, setQuantity, removeItem } = useCart();
  const [result, setResult] = useState<QuoteResult>();
  const [city, setCity] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const key = JSON.stringify({ items: lines.map(({ sku, quantity }) => ({ sku, quantity })), city: city.trim() || undefined });
  const hasItems = lines.length > 0;

  useEffect(() => {
    setCity(readDeliveryCity());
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
          : { key, error: body.error ?? "Review which items are available before checking out." });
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

  return (
    <main className="commerce-shell">
      <CheckoutBreadcrumb page="Cart" />
      <header className="commerce-page-heading">
        <h1>Your cart</h1>
        {ready && count > 0 && <p>{count} {count === 1 ? "item" : "items"}</p>}
      </header>

      {!ready ? <CommerceNote>Loading your cart…</CommerceNote> : lines.length === 0 ? <EmptyCart /> : (
        <div className="commerce-grid">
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

          <aside className="commerce-panel commerce-summary" aria-label="Order summary">
            <h2>Order summary</h2>
            <div className="commerce-field">
              <label htmlFor="cart-delivery-city">Estimate delivery</label>
              <input id="cart-delivery-city" name="city" autoComplete="address-level2" placeholder="Enter your city" value={city} onChange={(event) => { setCity(event.target.value); rememberDeliveryCity(event.target.value); }} maxLength={100} />
            </div>
            {quote?.deliveryEstimate && <p className="commerce-delivery-estimate"><Truck size={16} aria-hidden="true" /> {quote.deliveryEstimate}</p>}
            <OrderTotals subtotal={quote?.subtotal ?? estimatedSubtotal} discount={quote?.discount} shipping={quote?.city ? quote.shipping : undefined} tax={quote?.city ? quote.tax : undefined} total={quote?.city ? quote.total : undefined} estimate />
            {changedPrice && <CommerceNote>Your cart reflects current product prices.</CommerceNote>}
            {currentResult?.error && <CommerceNote error>{currentResult.error} <button type="button" className="commerce-inline-button" onClick={() => window.location.reload()}>Refresh cart</button></CommerceNote>}
            <div className="commerce-field">
              <label htmlFor="cart-name">Your name (optional)</label>
              <input id="cart-name" name="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
            </div>
            <div className="commerce-field">
              <label htmlFor="cart-address">Delivery address (optional)</label>
              <textarea id="cart-address" name="address" autoComplete="street-address" rows={2} value={address} onChange={(event) => setAddress(event.target.value)} maxLength={350} />
            </div>
            {quote ? (
              <a href={buildWhatsAppUrl(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || defaultWhatsAppNumber, quote, { name, city, address })} target="_blank" rel="noopener noreferrer" className="commerce-button commerce-button-primary"><MessageCircle size={18} aria-hidden="true" /> Order on WhatsApp</a>
            ) : (
              <button type="button" className="commerce-button commerce-button-primary" disabled>{currentResult?.error ? "Ordering unavailable" : "Checking availability…"}</button>
            )}
            <p className="commerce-summary-footnote"><LockKeyhole size={15} aria-hidden="true" /> Prices are checked on our server. We confirm your order and delivery on WhatsApp.</p>
          </aside>
        </div>
      )}
    </main>
  );
}
