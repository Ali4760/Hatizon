"use client";

import { ShoppingBag, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatPkr, type CodOrder, type CodOrderStatus } from "@/lib/commerce";
import { errorText, managerApi } from "./manager-api";

const statuses: CodOrderStatus[] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

export function CodOrderPanel({ orders, updated, deleted }: {
  orders: CodOrder[];
  updated: (order: CodOrder) => void;
  deleted: (id: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function changeStatus(order: CodOrder, status: CodOrderStatus) {
    setBusyId(order.id);
    setError("");
    try {
      const result = await managerApi<{ order: CodOrder }>(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      updated(result.order);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusyId(null);
    }
  }

  async function removeOrder(order: CodOrder) {
    if (!window.confirm(`Delete COD order ${order.reference}?`)) return;
    setBusyId(order.id);
    setError("");
    try {
      await managerApi(`/api/admin/orders/${encodeURIComponent(order.id)}`, { method: "DELETE" });
      deleted(order.id);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="hz-manager-card">
      <div className="hz-card-heading">
        <div>
          <h2>Cash on Delivery orders</h2>
          <p>Orders booked on the storefront appear here. Update status or delete test orders.</p>
        </div>
      </div>
      {error && <p className="hz-manager-error" role="alert">{error}</p>}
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
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th><span className="hz-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <strong>{order.reference}</strong>
                    <small>{new Date(order.createdAt).toLocaleString()}</small>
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
                  </td>
                  <td><strong>{formatPkr(order.quote.total)}</strong></td>
                  <td>
                    <select
                      aria-label={`Status for ${order.reference}`}
                      value={order.status}
                      disabled={busyId === order.id}
                      onChange={(event) => void changeStatus(order, event.target.value as CodOrderStatus)}
                    >
                      {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="hz-icon-btn"
                      disabled={busyId === order.id}
                      aria-label={`Delete order ${order.reference}`}
                      onClick={() => void removeOrder(order)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
