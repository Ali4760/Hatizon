"use client";

import { Package, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import type { PublicTrackOrder } from "@/lib/commerce";
import { CheckoutBreadcrumb, CommerceNote, formatPrice } from "@/components/cart-ui";
import { readLocalOrders, saveLocalOrder, type SavedLocalOrder } from "@/components/order-history";

export function TrackLookup() {
  const router = useRouter();
  const [recent, setRecent] = useState<SavedLocalOrder[]>([]);
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setRecent(readLocalOrders());
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/cod-orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, phone }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.order) {
        setError(body?.error || "We could not find an order matching those details.");
        return;
      }
      const order = body.order as PublicTrackOrder;
      saveLocalOrder({
        reference: order.reference,
        token: order.trackingToken,
        total: order.quote.total,
        createdAt: order.createdAt,
      });
      router.push(`/track/${encodeURIComponent(order.trackingToken)}`);
    } catch {
      setError("Network error while looking up your order. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="commerce-shell">
      <CheckoutBreadcrumb page="Track order" />
      <header className="commerce-page-heading">
        <h1>Track your order</h1>
        <p>Check live delivery status using your order reference and mobile number.</p>
      </header>

      <div className="commerce-grid">
        <section className="commerce-panel commerce-track-lookup" aria-label="Order lookup">
          <h2>Find an order</h2>
          <p>Enter the reference from your confirmation screen (for example <code>HTZ-3F8A12</code>) and the mobile number used at booking.</p>
          {error && <CommerceNote error>{error}</CommerceNote>}
          <form onSubmit={(event) => void submit(event)}>
            <div className="commerce-field">
              <label htmlFor="track-ref">Order reference *</label>
              <input id="track-ref" name="reference" required maxLength={32} value={reference} onChange={(event) => setReference(event.target.value)} placeholder="HTZ-3F8A12" />
            </div>
            <div className="commerce-field">
              <label htmlFor="track-phone">Mobile number *</label>
              <input id="track-phone" name="phone" type="tel" required maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="03XX-XXXXXXX" />
            </div>
            <button type="submit" className="commerce-button commerce-button-primary" disabled={busy}>
              <Search size={18} aria-hidden="true" /> {busy ? "Checking…" : "Track order"}
            </button>
          </form>
        </section>

        <aside className="commerce-panel commerce-summary" aria-label="Recent orders on this device">
          <h2>Recent on this browser</h2>
          {recent.length === 0 ? (
            <p className="commerce-field-help">Orders placed on this browser appear here automatically.</p>
          ) : (
            <ul className="commerce-compact-lines">
              {recent.map((entry) => (
                <li key={entry.reference}>
                  <span className="commerce-product-image" aria-hidden="true"><Package size={20} /></span>
                  <span>
                    <Link href={`/track/${encodeURIComponent(entry.token)}`} className="commerce-text-link">{entry.reference}</Link>
                    <small>{new Date(entry.createdAt).toLocaleDateString()}</small>
                  </span>
                  <strong>{formatPrice(entry.total)}</strong>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
