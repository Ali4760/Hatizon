import { CheckCircle2, Clock, MessageCircle, Package, Truck, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckoutBreadcrumb, CommerceNote, CommerceProductImage, formatPrice, OrderTotals } from "@/components/cart-ui";
import type { CodOrderStatus } from "@/lib/commerce";
import { getPublicOrderByToken } from "@/lib/cod-orders";
import { defaultWhatsAppNumber, whatsAppChatUrl } from "@/lib/whatsapp";
import "../../cart/commerce.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order status",
  robots: { index: false, follow: false },
};

const statusLabel: Record<CodOrderStatus, string> = {
  pending: "Order received — awaiting confirmation",
  confirmed: "Confirmed & packing",
  shipped: "Dispatched with courier",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const steps: Array<{ key: CodOrderStatus; label: string }> = [
  { key: "pending", label: "Received" },
  { key: "confirmed", label: "Confirmed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

export default async function OrderTrackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getPublicOrderByToken(token);
  if (!order) notFound();

  const stepIndex = steps.findIndex((step) => step.key === order.status);
  const whatsappHref = whatsAppChatUrl(
    process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || defaultWhatsAppNumber,
    `Hello Hatizon, I am checking on COD order ${order.reference}.`,
  );

  return (
    <main className="commerce-shell">
      <CheckoutBreadcrumb page={order.reference} />
      <header className="commerce-page-heading">
        <h1>Order {order.reference}</h1>
        <p>Placed on {new Date(order.createdAt).toLocaleDateString("en-PK", { dateStyle: "medium" })} for {order.customerName}</p>
      </header>

      <div className="commerce-grid">
        <section className="commerce-panel commerce-progress-panel" aria-label="Delivery progress">
          <span className={`commerce-order-status ${order.status === "delivered" ? "commerce-order-status-success" : order.status === "cancelled" ? "commerce-order-status-error" : ""}`}>
            {order.status === "delivered" ? <CheckCircle2 size={16} aria-hidden="true" />
              : order.status === "cancelled" ? <XCircle size={16} aria-hidden="true" />
              : order.status === "shipped" ? <Truck size={16} aria-hidden="true" />
              : order.status === "confirmed" ? <Package size={16} aria-hidden="true" />
              : <Clock size={16} aria-hidden="true" />}
            {statusLabel[order.status]}
          </span>

          {order.status !== "cancelled" && (
            <ol className="commerce-track-steps" aria-label="Order milestones">
              {steps.map((step, index) => (
                <li key={step.key} className={index <= stepIndex ? "done" : ""}>
                  <strong>{step.label}</strong>
                </li>
              ))}
            </ol>
          )}

          <dl className="commerce-status-details">
            <div><dt>Reference</dt><dd><strong>{order.reference}</strong></dd></div>
            <div><dt>Delivery city</dt><dd>{order.city}</dd></div>
            <div><dt>Payment</dt><dd>Cash on Delivery ({formatPrice(order.quote.total)})</dd></div>
            {order.courier && <div><dt>Courier</dt><dd>{order.courier}</dd></div>}
            {order.trackingNumber && <div><dt>Courier tracking</dt><dd><strong>{order.trackingNumber}</strong></dd></div>}
            <div><dt>Last updated</dt><dd>{new Date(order.updatedAt).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" })}</dd></div>
          </dl>

          <CommerceNote>Ping support on WhatsApp about your order for faster delivery.</CommerceNote>
          <div className="commerce-action-row">
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="commerce-button commerce-button-primary">
              <MessageCircle size={18} aria-hidden="true" /> Contact WhatsApp
            </a>
            <Link href="/track" className="commerce-button">Look up another order</Link>
          </div>
        </section>

        <aside className="commerce-panel commerce-summary" aria-label="Ordered items">
          <h2>Items ({order.quote.items.reduce((sum, item) => sum + item.quantity, 0)})</h2>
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
          <OrderTotals subtotal={order.quote.subtotal} discount={order.quote.discount} shipping={order.quote.city ? order.quote.shipping : undefined} total={order.quote.total} />
        </aside>
      </div>
    </main>
  );
}
