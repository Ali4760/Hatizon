"use client";

import { MessageCircle, Package, Search, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { isValidPakistaniPhone, type PublicTrackOrder } from "@/lib/commerce";
import { CheckoutBreadcrumb, CommerceNote, CommerceProductImage, formatPrice } from "@/components/cart-ui";
import { invalidInputClass, readGuestSession, readLocalOrders, saveLocalOrder, type SavedLocalOrder } from "@/components/order-history";
import { OrderMilestoneSteps, OrderStatusBadge } from "@/components/order-status-badge";
import { defaultWhatsAppNumber, whatsAppChatUrl } from "@/lib/whatsapp";

export function OrdersView({
  initialOrders,
  initialProfile,
}: {
  initialOrders: PublicTrackOrder[];
  initialProfile: { name: string; phone: string } | null;
}) {
  const router = useRouter();
  const [orders, setOrders] = useState<PublicTrackOrder[]>(initialOrders);
  const [profile, setProfile] = useState<{ name: string; phone: string } | null>(initialProfile);
  const [loading, setLoading] = useState(initialOrders.length === 0);
  const [recentLocal, setRecentLocal] = useState<SavedLocalOrder[]>([]);
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ reference?: string; phone?: string }>({});
  const [shakeTick, setShakeTick] = useState(0);

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || defaultWhatsAppNumber;

  useEffect(() => {
    setRecentLocal(readLocalOrders());
    const guest = readGuestSession();
    if (guest && !profile) {
      setProfile({ name: guest.name, phone: guest.phone });
    }
    if (!guest?.token && initialOrders.length > 0) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch("/api/orders", {
      headers: guest?.token ? { "x-hatizon-guest": guest.token } : undefined,
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (cancelled || !body) return;
        if (Array.isArray(body.orders) && (body.orders.length > 0 || initialOrders.length === 0)) {
          setOrders(body.orders as PublicTrackOrder[]);
        }
        if (body.profile) {
          setProfile(body.profile as { name: string; phone: string });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialOrders.length, profile]);

  async function lookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { reference?: string; phone?: string } = {};
    if (!/^HTZ-[A-F0-9]{6,12}$/i.test(reference.trim())) nextErrors.reference = "Enter a valid order reference (e.g. HTZ-3F8A12)";
    if (!isValidPakistaniPhone(phone)) nextErrors.phone = "Enter a valid Pakistani mobile number (e.g. 03001234567)";
    if (nextErrors.reference || nextErrors.phone) {
      setFieldErrors(nextErrors);
      setError(nextErrors.reference || nextErrors.phone || "");
      setShakeTick((tick) => tick + 1);
      document.getElementById(nextErrors.reference ? "track-ref" : "track-phone")?.focus();
      return;
    }

    setFieldErrors({});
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
        setFieldErrors({ reference: " ", phone: " " });
        setShakeTick((tick) => tick + 1);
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
      <CheckoutBreadcrumb page="My orders" />
      <header className="commerce-page-heading">
        <h1>My orders</h1>
        {profile ? (
          <p>Showing orders for <strong>{profile.name}</strong> ({profile.phone})</p>
        ) : (
          <p>Check live status updates for your Cash on Delivery orders.</p>
        )}
      </header>

      <div className="commerce-orders-layout">
        <section className="commerce-orders-main" aria-label="Order list">
          {loading ? (
            <section className="commerce-panel">
              <p className="commerce-field-help">Loading your orders…</p>
            </section>
          ) : orders.length === 0 ? (
            <section className="commerce-panel commerce-empty">
              <ShoppingBag size={36} aria-hidden="true" />
              <h2>No orders on this browser yet</h2>
              <p>When you place a Cash on Delivery order, you are automatically signed in here so you can follow every delivery stage.</p>
              <Link href="/shop" className="commerce-button commerce-button-primary">Browse products</Link>
              {recentLocal.length > 0 && (
                <div className="commerce-local-links">
                  <strong>Saved links on this device:</strong>
                  <ul>
                    {recentLocal.map((entry) => (
                      <li key={entry.reference}>
                        <Link href={`/track/${encodeURIComponent(entry.token)}`} className="commerce-text-link">
                          {entry.reference} — {formatPrice(entry.total)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ) : (
            <div className="commerce-orders-stack">
              {orders.map((order) => {
                const whatsappHref = whatsAppChatUrl(
                  whatsappNumber,
                  `Hello Hatizon, I am checking on COD order ${order.reference}.`,
                );
                return (
                  <article key={order.reference} className="commerce-panel commerce-order-card">
                    <div className="commerce-order-card-head">
                      <div>
                        <h2>Order {order.reference}</h2>
                        <p className="commerce-field-help">
                          Placed {new Date(order.createdAt).toLocaleDateString("en-PK", { dateStyle: "medium" })} · {order.city}
                        </p>
                      </div>
                      <OrderStatusBadge status={order.status} />
                    </div>

                    <OrderMilestoneSteps status={order.status} />

                    {(order.courier || order.trackingNumber) && (
                      <div className="commerce-order-courier">
                        <span><strong>Courier:</strong> {order.courier || "Standard"}</span>
                        {order.trackingNumber && <span><strong>Tracking #:</strong> {order.trackingNumber}</span>}
                      </div>
                    )}

                    <ul className="commerce-compact-lines">
                      {order.quote.items.map((item) => (
                        <li key={item.sku}>
                          <CommerceProductImage image={item.image} />
                          <span>
                            {item.productName}
                            <small>{item.variantName} × {item.quantity}</small>
                          </span>
                          <strong>{formatPrice(item.lineTotal)}</strong>
                        </li>
                      ))}
                    </ul>

                    <div className="commerce-order-card-foot">
                      <div className="commerce-order-total">
                        <span>Cash on Delivery</span>
                        <strong>{formatPrice(order.quote.total)}</strong>
                      </div>
                      <div className="commerce-action-row">
                        {order.trackingToken && (
                          <Link href={`/track/${encodeURIComponent(order.trackingToken)}`} className="commerce-button">
                            Order details
                          </Link>
                        )}
                        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="commerce-button commerce-button-primary">
                          <MessageCircle size={17} aria-hidden="true" /> WhatsApp support
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="commerce-panel commerce-track-lookup" aria-label="Find an order from another device">
          <h2>Find another order</h2>
          <p>Ordered from a different phone? Enter your reference (e.g. <code>HTZ-3F8A12</code>) and mobile number.</p>
          {error && <CommerceNote error>{error}</CommerceNote>}
          <form noValidate onSubmit={(event) => void lookupSubmit(event)}>
            <div className="commerce-field">
              <label htmlFor="track-ref">Order reference *</label>
              <input id="track-ref" name="reference" required maxLength={32} className={invalidInputClass(Boolean(fieldErrors.reference), shakeTick)} aria-invalid={Boolean(fieldErrors.reference)} value={reference} onChange={(event) => { setReference(event.target.value); setFieldErrors((c) => ({ ...c, reference: undefined })); }} placeholder="HTZ-3F8A12" />
              {fieldErrors.reference?.trim() && <span className="commerce-field-error" role="alert">{fieldErrors.reference}</span>}
            </div>
            <div className="commerce-field">
              <label htmlFor="track-phone">Mobile number *</label>
              <input id="track-phone" name="phone" type="tel" required maxLength={30} className={invalidInputClass(Boolean(fieldErrors.phone), shakeTick)} aria-invalid={Boolean(fieldErrors.phone)} value={phone} onChange={(event) => { setPhone(event.target.value); setFieldErrors((c) => ({ ...c, phone: undefined })); }} placeholder="03XX-XXXXXXX" />
              {fieldErrors.phone?.trim() && <span className="commerce-field-error" role="alert">{fieldErrors.phone}</span>}
            </div>
            <button type="submit" className="commerce-button commerce-button-primary" disabled={busy}>
              <Search size={18} aria-hidden="true" /> {busy ? "Checking…" : "Find order"}
            </button>
          </form>
          <p className="commerce-field-help commerce-orders-note">
            <Package size={15} aria-hidden="true" /> Your orders stay saved here automatically on this device.
          </p>
        </aside>
      </div>
    </main>
  );
}
