"use client";

import { CircleCheck, CircleX, Clock3 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckoutBreadcrumb, CommerceNote, CommerceProductImage, OrderTotals, formatPrice } from "@/components/cart-ui";
import type { PaymentMethod, PaymentStatus, PublicOrder, ShipmentStatus } from "@/lib/commerce";

const METHODS: Record<PaymentMethod, string> = {
  card: "Credit or debit card",
  easypaisa: "Easypaisa",
  jazzcash: "JazzCash",
};

const PAYMENT_STATUSES: Record<PaymentStatus, string> = {
  pending: "Payment pending",
  paid: "Payment confirmed",
  failed: "Payment failed",
  expired: "Payment expired",
};

const SHIPMENT_STATUSES: Record<ShipmentStatus, string> = {
  unfulfilled: "Awaiting fulfillment",
  packing: "Preparing shipment",
  shipped: "Shipped",
  delivered: "Delivered",
  returned: "Returned",
};

type PaymentAction = "paid" | "failed" | "retry";

export function OrderPage({ token }: { token: string }) {
  const [order, setOrder] = useState<PublicOrder>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const url = `/api/orders/${encodeURIComponent(token)}`;
  const valid = /^[A-Za-z0-9_-]{24,160}$/.test(token);

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        const result = await response.json();
        if (response.ok && result.order) setOrder(result.order);
        else setError("We couldn’t open that order. Check your private link or contact support.");
      } catch {
        if (!controller.signal.aborted) setError("We couldn’t load the order right now. Please try again.");
      }
    }
    void load();
    return () => controller.abort();
  }, [url, valid]);

  async function update(action?: PaymentAction) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const response = action ? await fetch(`${url}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome: action }),
        cache: "no-store",
      }) : await fetch(url, { cache: "no-store" });
      const result = await response.json();
      if (response.ok && result.order) setOrder(result.order);
      else setError(result.error ?? "We couldn’t check this order. Please try again.");
    } catch {
      setError("We couldn’t check this order. Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const paid = order?.paymentStatus === "paid";
  const finalFailure = order?.paymentStatus === "failed" || order?.paymentStatus === "expired";
  const status = order?.status === "cancelled" && !finalFailure ? "Order cancelled" : order ? PAYMENT_STATUSES[order.paymentStatus] : "";
  const StatusIcon = paid ? CircleCheck : finalFailure || order?.status === "cancelled" ? CircleX : Clock3;
  const style = paid ? "commerce-order-status-success" : finalFailure || order?.status === "cancelled" ? "commerce-order-status-error" : "";

  return (
    <main className="commerce-shell">
      <CheckoutBreadcrumb page="Order status" />
      <header className="commerce-page-heading">
        <h1>{order?.status === "confirmed" && paid ? "Order confirmed" : "Order status"}</h1>
        {order && <p>Order {order.reference}</p>}
      </header>

      {!valid ? (
        <div className="commerce-panel commerce-track-lookup">
          <CommerceNote error>This order link is invalid.</CommerceNote>
          <Link href="/track" className="commerce-button">Open another link</Link>
        </div>
      ) : !order ? (
        error ? <div className="commerce-panel commerce-track-lookup">
          <CommerceNote error>{error}</CommerceNote>
          <div className="commerce-action-row">
            <button type="button" className="commerce-button" disabled={busy} onClick={() => void update()}>{busy ? "Checking…" : "Try again"}</button>
            <Link href="/help/contact" className="commerce-button">Get help</Link>
          </div>
        </div> : <CommerceNote>Loading your order…</CommerceNote>
      ) : (
        <div className="commerce-grid">
          <section className="commerce-panel commerce-progress-panel" aria-label="Payment and delivery status">
            <span className={`commerce-order-status ${style}`} aria-live="polite"><StatusIcon size={17} aria-hidden="true" />{status}</span>
            <h2>Payment and delivery</h2>
            <dl className="commerce-status-details">
              <div><dt>Payment method</dt><dd>{METHODS[order.paymentMethod]}</dd></div>
              <div><dt>Delivery status</dt><dd>{SHIPMENT_STATUSES[order.shipmentStatus]}</dd></div>
              {order.quote.city && <div><dt>Delivery city</dt><dd>{order.quote.city}</dd></div>}
              {order.quote.deliveryEstimate && <div><dt>Delivery estimate</dt><dd>{order.quote.deliveryEstimate}</dd></div>}
              {order.courier && <div><dt>Courier</dt><dd>{order.courier}</dd></div>}
              {order.trackingNumber && <div><dt>Tracking number</dt><dd>{order.trackingNumber}</dd></div>}
            </dl>

            {order.paymentStatus === "pending" && order.status !== "cancelled" && <CommerceNote>Haziton is waiting for payment confirmation. Check the status here before trying another payment.</CommerceNote>}
            {finalFailure && !order.demo && <CommerceNote>For help completing this order or checking a debit, contact support with your order reference.</CommerceNote>}
            {error && <CommerceNote error>{error}</CommerceNote>}

            {order.demo && !paid && (finalFailure || (order.paymentStatus === "pending" && order.status !== "cancelled")) && (
              <>
                <CommerceNote>This is a demo order. Use the controls below to simulate the gateway outcome.</CommerceNote>
                <div className="commerce-action-row">
                  {order.paymentStatus === "pending" ? (
                    <>
                      <button type="button" className="commerce-button commerce-button-primary" disabled={busy} onClick={() => void update("paid")}>Complete test payment</button>
                      <button type="button" className="commerce-button" disabled={busy} onClick={() => void update("failed")}>Simulate payment failure</button>
                    </>
                  ) : finalFailure && (
                    <button type="button" className="commerce-button commerce-button-primary" disabled={busy} onClick={() => void update("retry")}>Retry test payment</button>
                  )}
                </div>
              </>
            )}

            <div className="commerce-action-row">
              <button type="button" className="commerce-button" disabled={busy} onClick={() => void update()}>{busy ? "Checking…" : "Check status"}</button>
              <Link href="/help/contact" className="commerce-button">Get help</Link>
            </div>
            <p className="commerce-policy">For a return or warranty request, see our <Link href="/help/returns" className="commerce-text-link">returns policy</Link> and keep your order reference handy.</p>
          </section>

          <aside className="commerce-panel commerce-summary" aria-label="Order summary">
            <h2>Order summary</h2>
            <ul className="commerce-compact-lines">
              {order.quote.items.map((line) => (
                <li key={line.sku}>
                  <CommerceProductImage image={line.image} />
                  <span>{line.productName}<small>{line.variantName} · Qty {line.quantity}</small></span>
                  <strong>{formatPrice(line.lineTotal)}</strong>
                </li>
              ))}
            </ul>
            <OrderTotals subtotal={order.quote.subtotal} discount={order.quote.discount} shipping={order.quote.shipping} tax={order.quote.tax} total={order.quote.total} />
            <Link href="/shop" className="commerce-button">Continue shopping</Link>
          </aside>
        </div>
      )}
    </main>
  );
}
