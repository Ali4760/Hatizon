"use client";

import { CreditCard, LockKeyhole, Smartphone, Truck, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useCart, type CartLine } from "@/components/cart-state";
import {
  CHECKOUT_ATTEMPT_KEY, RECENT_ORDER_KEY, CheckoutBreadcrumb, CommerceNote, CommerceProductImage,
  EmptyCart, OrderTotals, formatPrice, readDeliveryCity, rememberDeliveryCity,
} from "@/components/cart-ui";
import type { CartQuote, OrderCustomer, PaymentMethod } from "@/lib/commerce";

const FORM_ID = "haziton-checkout-details";
const PAYMENT_METHODS = [
  { id: "card", label: "Credit or debit card", icon: CreditCard },
  { id: "easypaisa", label: "Easypaisa", icon: Smartphone },
  { id: "jazzcash", label: "JazzCash", icon: Wallet },
] as const;

type CheckoutConfig = { modes: { demo: boolean; live: boolean } };
type OrderAttempt = { fingerprint: string; id: string };

async function checkoutAttempt(payload: object, previous?: OrderAttempt): Promise<OrderAttempt> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (previous?.fingerprint === fingerprint) return previous;

  const next = { fingerprint, id: window.crypto.randomUUID() };
  try {
    const stored: unknown = JSON.parse(window.sessionStorage.getItem(CHECKOUT_ATTEMPT_KEY) ?? "null");
    if (stored && typeof stored === "object" && "fingerprint" in stored && stored.fingerprint === fingerprint
      && "id" in stored && typeof stored.id === "string") {
      return { fingerprint, id: stored.id };
    }
    window.sessionStorage.setItem(CHECKOUT_ATTEMPT_KEY, JSON.stringify(next));
  } catch {
    // The in-memory attempt still protects retries while this page remains open.
  }

  return next;
}

function orderContact(form: HTMLFormElement): OrderCustomer {
  const fields = new FormData(form);
  const get = (name: string) => String(fields.get(name) ?? "").trim();
  return {
    name: get("name"),
    email: get("email"),
    phone: get("phone"),
    address: get("address"),
    city: get("city"),
    postalCode: get("postalCode") || undefined,
  };
}

export function CheckoutPage({ directLines, directError }: { directLines?: CartLine[]; directError?: string }) {
  const router = useRouter();
  const { lines: cartLines, ready, removePurchasedItems } = useCart();
  const lines = directLines ?? cartLines;
  const [config, setConfig] = useState<CheckoutConfig>();
  const [configError, setConfigError] = useState("");
  const [city, setCity] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [review, setReview] = useState<{ key: string; quote: CartQuote }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);
  const attemptRef = useRef<OrderAttempt>(undefined);
  const exhausted = useRef(false);
  const summaryRef = useRef<HTMLElement>(null);
  const items = lines.map(({ sku, quantity }) => ({ sku, quantity }));
  const key = JSON.stringify({ items, city });
  const currentQuote = review?.key === key ? review.quote : undefined;
  const canPay = Boolean(config?.modes.demo || config?.modes.live);

  useEffect(() => {
    setCity(readDeliveryCity());
    const controller = new AbortController();
    async function loadConfig() {
      try {
        const response = await fetch("/api/cart/quote", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Configuration unavailable");
        const settings: CheckoutConfig = await response.json();
        setConfig(settings);
      } catch {
        if (!controller.signal.aborted) setConfigError("Checkout is temporarily unavailable. Your cart is saved.");
      }
    }
    void loadConfig();
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || exhausted.current || items.length === 0) return;
    const customer = orderContact(event.currentTarget);
    if (!customer.city) {
      setError("Enter your delivery city.");
      return;
    }

    inFlight.current = true;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      if (!currentQuote) {
        const response = await fetch("/api/cart/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, city: customer.city }),
        });
        const result = await response.json();
        if (!response.ok || !result.quote) {
          setError(result.error ?? "Some items are no longer available. Please review your cart.");
          return;
        }
        setReview({ key, quote: result.quote });
        setNotice("Review the delivery charge and total, then place your order.");
        summaryRef.current?.focus();
        return;
      }

      if (!canPay) return;
      const payload = { items, customer, method, quoteFingerprint: currentQuote.fingerprint };
      const attempt = await checkoutAttempt(payload, attemptRef.current);
      attemptRef.current = attempt;
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, idempotencyKey: attempt.id }),
      });
      const result = await response.json();
      if (!response.ok || !result.order || typeof result.token !== "string") {
        if (response.status === 409) {
          setReview(result.quote ? { key, quote: result.quote } : undefined);
          setError(result.error ?? "Your order total changed. Review the new total before continuing.");
        } else {
          setError(result.error ?? "Checkout could not be started. Your cart is saved.");
        }
        return;
      }

      exhausted.current = true;
      const orderPath = `/track/${encodeURIComponent(result.token)}`;
      try {
        window.sessionStorage.setItem(RECENT_ORDER_KEY, orderPath);
        window.sessionStorage.removeItem(CHECKOUT_ATTEMPT_KEY);
      } catch {
        // Order tracking remains available through the URL.
      }
      if (!directLines) removePurchasedItems(items);
      if (typeof result.checkoutUrl === "string" && !result.order.demo) {
        const paymentUrl = new URL(result.checkoutUrl, window.location.origin);
        if (paymentUrl.protocol === "https:" && paymentUrl.origin !== window.location.origin) {
          window.location.assign(paymentUrl.href);
          return;
        }
      }
      router.push(orderPath);
    } catch {
      setError("We couldn’t confirm the checkout request. Try again using the same details.");
    } finally {
      inFlight.current = false;
      if (!exhausted.current) setLoading(false);
    }
  }

  return (
    <main className="commerce-shell">
      <CheckoutBreadcrumb page="Checkout" />
      <header className="commerce-page-heading"><h1>Checkout</h1></header>

      {directError ? <section className="commerce-panel"><CommerceNote error>{directError}</CommerceNote><Link href="/shop" className="commerce-button commerce-button-primary">Return to shop</Link></section>
        : !ready && !directLines ? <CommerceNote>Loading checkout…</CommerceNote> : !lines.length && !loading ? <EmptyCart /> : (
        <div className="commerce-grid">
          <form id={FORM_ID} className="commerce-form" onSubmit={submit}>
            <section className="commerce-panel">
              <fieldset className="commerce-fields" disabled={loading}>
                <legend>Contact</legend>
                <div className="commerce-fields-grid">
                  <div className="commerce-field commerce-field-wide">
                    <label htmlFor="checkout-name">Full name</label>
                    <input id="checkout-name" name="name" autoComplete="name" minLength={2} maxLength={100} required />
                  </div>
                  <div className="commerce-field">
                    <label htmlFor="checkout-email">Email address</label>
                    <input id="checkout-email" name="email" type="email" autoComplete="email" maxLength={254} required />
                  </div>
                  <div className="commerce-field">
                    <label htmlFor="checkout-phone">Mobile number</label>
                    <input id="checkout-phone" name="phone" type="tel" autoComplete="tel" placeholder="03XX XXXXXXX" maxLength={24} required />
                  </div>
                </div>
              </fieldset>
            </section>

            <section className="commerce-panel">
              <fieldset className="commerce-fields" disabled={loading}>
                <legend>Delivery in Pakistan</legend>
                <div className="commerce-fields-grid">
                  <div className="commerce-field commerce-field-wide">
                    <label htmlFor="checkout-address">Street address</label>
                    <textarea id="checkout-address" name="address" autoComplete="street-address" rows={2} minLength={8} maxLength={240} required />
                  </div>
                  <div className="commerce-field">
                    <label htmlFor="checkout-city">City</label>
                    <input id="checkout-city" name="city" autoComplete="address-level2" placeholder="Enter your city" value={city} onChange={(event) => { setCity(event.target.value); rememberDeliveryCity(event.target.value); setError(""); setNotice(""); }} maxLength={100} required />
                  </div>
                  <div className="commerce-field">
                    <label htmlFor="checkout-postal">Postal code (optional)</label>
                    <input id="checkout-postal" name="postalCode" autoComplete="postal-code" inputMode="numeric" maxLength={5} pattern="[0-9]{5}" />
                  </div>
                </div>
              </fieldset>
            </section>

            <section className="commerce-panel">
              <fieldset className="commerce-fields" disabled={loading}>
                <legend>Payment method</legend>
                {canPay ? (
                  <>
                    {config?.modes.demo && !config.modes.live && <CommerceNote>Demo checkout uses simulated payments. It never charges a card or wallet.</CommerceNote>}
                    <div className="commerce-payment-methods">
                      {PAYMENT_METHODS.map(({ id, label, icon: Icon }) => (
                        <label key={id} className="commerce-method">
                          <input type="radio" name="payment-method" value={id} checked={method === id} onChange={() => setMethod(id)} />
                          <Icon size={18} aria-hidden="true" /><span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </>
                ) : <p className="commerce-field-help">{config ? "Online payment is currently unavailable." : "Checking payment availability…"}</p>}
                <p className="commerce-policy">Review our <Link className="commerce-text-link" href="/help/returns">return and warranty policy</Link> before placing your order.</p>
              </fieldset>
            </section>
          </form>

          <aside className="commerce-panel commerce-summary" aria-label="Order summary" ref={summaryRef} tabIndex={-1}>
            <h2>Order summary</h2>
            <ul className="commerce-compact-lines">
              {lines.map((line) => {
                const confirmed = currentQuote?.items.find((item) => item.sku === line.sku);
                return (
                  <li key={line.sku}>
                    <CommerceProductImage image={confirmed?.image ?? line.image} />
                    <span>{confirmed?.productName ?? line.name}<small>{[confirmed?.variantName ?? line.variant, `Qty ${line.quantity}`].filter(Boolean).join(" · ")}</small></span>
                    <strong>{formatPrice(confirmed?.lineTotal ?? line.unitPrice * line.quantity)}</strong>
                  </li>
                );
              })}
            </ul>
            {currentQuote?.deliveryEstimate && <p className="commerce-delivery-estimate"><Truck size={16} aria-hidden="true" /> {currentQuote.deliveryEstimate}</p>}
            {directLines && <p className="commerce-summary-footnote">Buying this item now. Your saved cart is kept for later.</p>}
            <OrderTotals subtotal={currentQuote?.subtotal ?? lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)} discount={currentQuote?.discount} shipping={currentQuote?.shipping} tax={currentQuote?.tax} total={currentQuote?.total} />
            {notice && <CommerceNote>{notice}</CommerceNote>}
            {(error || configError) && <CommerceNote error>{error || configError}</CommerceNote>}
            <button type="submit" form={FORM_ID} className="commerce-button commerce-button-primary" disabled={loading || !config || Boolean(currentQuote && !canPay)}>
              {loading ? "Please wait…" : currentQuote ? "Place order" : "Review order"}
            </button>
            <p className="commerce-summary-footnote"><LockKeyhole size={15} aria-hidden="true" /> Secure payment</p>
          </aside>
        </div>
      )}
    </main>
  );
}
