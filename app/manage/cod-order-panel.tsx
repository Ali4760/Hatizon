"use client";

import { MessageCircle, Save, ShoppingBag, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { formatPkr, normalizeOrderStatus, ORDER_STATUS_LABELS, ORDER_STATUS_LIST, type CodOrder, type CodOrderStatus } from "@/lib/commerce";
import { buildCustomerStatusWhatsAppUrl } from "@/lib/whatsapp";
import { errorText, managerApi } from "./manager-api";

function OrderRow({ order, updated, deleted }: {
  order: CodOrder;
  updated: (order: CodOrder) => void;
  deleted: (id: string) => void;
}) {
  const initialStatus = normalizeOrderStatus(order.status);
  const [status, setStatus] = useState<CodOrderStatus>(initialStatus);
  const [courier, setCourier] = useState(order.courier || "");
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    setStatus(normalizeOrderStatus(order.status));
    setCourier(order.courier || "");
    setTrackingNumber(order.trackingNumber || "");
  }, [order.status, order.courier, order.trackingNumber]);

  const dirty = status !== initialStatus || courier !== (order.courier || "") || trackingNumber !== (order.trackingNumber || "");

  async function save(nextStatus: CodOrderStatus = status) {
    setBusy(true);
    setError("");
    try {
      const result = await managerApi<{ order: CodOrder }>(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, courier, trackingNumber }),
      });
      updated(result.order);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function removeOrder() {
    if (!window.confirm(`Delete COD order ${order.reference}?`)) return;
    setBusy(true);
    setError("");
    try {
      await managerApi(`/api/admin/orders/${encodeURIComponent(order.id)}`, { method: "DELETE" });
      deleted(order.id);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  const notifyUrl = buildCustomerStatusWhatsAppUrl(
    { ...order, status, courier: courier || undefined, trackingNumber: trackingNumber || undefined },
    origin,
  );

  return (
    <tr>
      <td>
        <strong>{order.reference}</strong>
        <small>{new Date(order.createdAt).toLocaleString()}</small>
        {error && <small className="hz-row-error">{error}</small>}
      </td>
      <td>
        <strong>{order.customer.name}</strong>
        <small>{order.customer.phone} · {order.customer.city}</small>
        <small>{order.customer.address}</small>
        {order.customer.notes && <small>Note: {order.customer.notes}</small>}
      </td>
      <td>
        {order.quote.items.map((item) => (
          <small key={item.sku}>{item.productName} ({item.variantName}) × {item.quantity}</small>
        ))}
        <strong>{formatPkr(order.quote.total)}</strong>
      </td>
      <td>
        <div className="hz-order-dispatch">
          <select aria-label={`Status for ${order.reference}`} value={status} disabled={busy} onChange={(event) => {
            const next = event.target.value as CodOrderStatus;
            setStatus(next);
            if (!dirty) void save(next);
          }}>
            {ORDER_STATUS_LIST.map((entry) => <option key={entry} value={entry}>{ORDER_STATUS_LABELS[entry]}</option>)}
          </select>
          <input aria-label={`Courier for ${order.reference}`} placeholder="Courier (TCS, Leopards…)" value={courier} maxLength={80} disabled={busy} onChange={(event) => setCourier(event.target.value)} />
          <input aria-label={`Tracking number for ${order.reference}`} placeholder="Tracking #" value={trackingNumber} maxLength={120} disabled={busy} onChange={(event) => setTrackingNumber(event.target.value)} />
        </div>
      </td>
      <td>
        <div className="hz-order-actions">
          {dirty && (
            <button type="button" className="hz-btn hz-primary hz-small" disabled={busy} onClick={() => void save()}>
              <Save size={15} aria-hidden="true" /> Save
            </button>
          )}
          <a href={notifyUrl} target="_blank" rel="noopener noreferrer" className="hz-btn hz-small" title="Send status update to customer on WhatsApp">
            <MessageCircle size={15} aria-hidden="true" /> Notify
          </a>
          <button type="button" className="hz-icon-btn" disabled={busy} aria-label={`Delete order ${order.reference}`} onClick={() => void removeOrder()}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
}

export function CodOrderPanel({ orders, updated, deleted }: {
  orders: CodOrder[];
  updated: (order: CodOrder) => void;
  deleted: (id: string) => void;
}) {
  return (
    <section className="hz-manager-card">
      <div className="hz-card-heading">
        <div>
          <h2>Cash on Delivery orders</h2>
          <p>Update order status or courier tracking, and click Notify to message the customer on WhatsApp.</p>
        </div>
      </div>
      {orders.length === 0 ? (
        <div className="hz-manager-empty">
          <ShoppingBag size={30} aria-hidden="true" />
          <h3>No COD orders yet</h3>
          <p>Customer Cash on Delivery bookings will appear here.</p>
        </div>
      ) : (
        <div className="hz-table-scroll">
          <table className="hz-manager-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Items & Total</th>
                <th>Status & Courier</th>
                <th><span className="hz-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <OrderRow key={order.id} order={order} updated={updated} deleted={deleted} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
