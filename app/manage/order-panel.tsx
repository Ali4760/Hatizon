"use client";

import { CircleDollarSign, PackageCheck, RefreshCw, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { formatPkr, type AdminOrder, type ShipmentStatus } from "@/lib/commerce";
import { errorText, managerApi } from "./manager-api";

const methodNames = { card: "Debit or credit card", easypaisa: "Easypaisa", jazzcash: "JazzCash" };
const shipmentLabels: Record<ShipmentStatus, string> = {
  unfulfilled: "Unfulfilled", packing: "Packing", shipped: "Shipped", delivered: "Delivered", returned: "Returned",
};
const validNext: Record<ShipmentStatus, ShipmentStatus[]> = {
  unfulfilled: ["packing"], packing: ["shipped"], shipped: ["delivered", "returned"], delivered: ["returned"], returned: [],
};

export function Status({ value }: { value: string }) {
  const tone = ["published", "paid", "delivered", "confirmed"].includes(value) ? "good"
    : ["pending", "packing", "unreconciled"].includes(value) ? "wait" : "neutral";
  return <span className={`hz-status hz-status-${tone}`}>{value.replaceAll("_", " ")}</span>;
}

export function OrderPanel({ orders, paymentOnly, updated }: {
  orders: AdminOrder[]; paymentOnly: boolean; updated: (order: AdminOrder) => void;
}) {
  const [selection, setSelection] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = orders.find((order) => order.id === selection);
  const [status, setStatus] = useState<ShipmentStatus | "">("");
  const [tracking, setTracking] = useState("");
  const [courier, setCourier] = useState("");
  const visible = !filter ? orders : orders.filter((order) => paymentOnly ? order.paymentStatus === filter : order.shipmentStatus === filter);

  useEffect(() => {
    if (!selected) return;
    setStatus(selected.paymentStatus === "paid" ? validNext[selected.shipmentStatus]?.[0] || "" : "");
    setTracking(selected.trackingNumber || "");
    setCourier(selected.courier || "");
  }, [selected]);

  async function refresh() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      const { order } = await managerApi<{ order: AdminOrder }>(`/api/admin/orders/${encodeURIComponent(selected.id)}`);
      updated(order);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function changeShipment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !status) return;
    setBusy(true);
    setError("");
    try {
      const { order } = await managerApi<{ order: AdminOrder }>(`/api/admin/orders/${encodeURIComponent(selected.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shipmentStatus: status, trackingNumber: tracking || undefined, courier: courier || undefined }),
      });
      updated(order);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <section className="hz-manager-card">
      <div className="hz-card-heading hz-list-heading">
        <div><h2>{paymentOnly ? "Payment review" : "Customer orders"}</h2>
          <p>{paymentOnly ? "Review gateway references, payment status, and unsettled transactions." : "Find customer orders and update shipment tracking."}</p></div>
        <label className="hz-filter-label">{paymentOnly ? "Payment status" : "Shipment status"}<select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">All statuses</option>
          {paymentOnly ? ["pending", "paid", "failed", "expired"].map((option) => <option key={option} value={option}>{option}</option>)
            : Object.entries(shipmentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      {visible.length === 0 ? <div className="hz-manager-empty">
        {paymentOnly ? <CircleDollarSign size={30} /> : <PackageCheck size={30} />}
        <h3>{paymentOnly ? "No matching payments" : "No matching orders"}</h3>
        <p>{filter ? "Choose all statuses to see the full list." : "Checkout activity will appear here."}</p>
      </div> : <div className="hz-table-scroll"><table className="hz-manager-table">
        <thead><tr><th>Order</th><th>{paymentOnly ? "Payment method" : "Customer"}</th><th>Total</th><th>Payment</th><th>{paymentOnly ? "Settlement" : "Shipment"}</th><th><span className="hz-sr">Action</span></th></tr></thead>
        <tbody>{visible.map((order) => <tr key={order.id}>
          <td><strong>{order.reference}</strong><small>{new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeZone: "Asia/Karachi" }).format(new Date(order.createdAt))}</small></td>
          <td>{paymentOnly ? methodNames[order.paymentMethod] : order.customer.name}</td><td>{formatPkr(order.quote.total)}</td>
          <td><Status value={order.paymentStatus} /></td><td><Status value={paymentOnly ? order.settlementStatus : order.shipmentStatus} /></td>
          <td><button type="button" className="hz-btn hz-small" onClick={() => { setError(""); setSelection(order.id); }}>View</button></td>
        </tr>)}</tbody>
      </table></div>}
    </section>
    {selected && <section className="hz-manager-card hz-order-detail">
      <div className="hz-card-heading"><div><h2>Order {selected.reference}</h2>
        <p>{selected.demo ? "Demo transaction" : "Customer transaction"}</p></div>
        <button type="button" className="hz-icon-btn" aria-label="Close order details" onClick={() => setSelection(null)}><X size={20} /></button>
      </div>
      {error && <p className="hz-manager-error" role="alert">{error}</p>}
      <div className="hz-order-facts">
        <div><h3>Payment</h3><dl><dt>Status</dt><dd><Status value={selected.paymentStatus} /></dd>
          <dt>Provider reference</dt><dd>{selected.providerReference || "Pending"}</dd><dt>Method</dt><dd>{methodNames[selected.paymentMethod]}</dd>
          <dt>Expected amount</dt><dd>{formatPkr(selected.quote.total)}</dd><dt>Attempts</dt><dd>{selected.paymentAttempts}</dd>
          <dt>Settlement</dt><dd><Status value={selected.settlementStatus} /></dd></dl>
          <button type="button" className="hz-btn" onClick={() => void refresh()} disabled={busy}><RefreshCw size={16} /> Refresh status</button>
        </div>
        <div><h3>Delivery</h3><dl><dt>Recipient</dt><dd>{selected.customer.name}</dd><dt>Phone</dt><dd>{selected.customer.phone}</dd>
          <dt>Address</dt><dd>{selected.customer.address}, {selected.customer.city}</dd><dt>Shipment</dt><dd><Status value={selected.shipmentStatus} /></dd>
          {selected.trackingNumber && <><dt>Tracking number</dt><dd>{selected.trackingNumber}</dd></>}
          {selected.courier && <><dt>Courier</dt><dd>{selected.courier}</dd></>}</dl>
        </div>
      </div>
      <div className="hz-order-items"><h3>Items</h3><ul>{selected.quote.items.map((item) => <li key={item.sku}>
        <span>{item.productName} · {item.variantName} · Qty {item.quantity}</span><strong>{formatPkr(item.lineTotal)}</strong>
      </li>)}</ul></div>
      {!paymentOnly && status && <form onSubmit={changeShipment} className="hz-shipment-form">
        <label>Next shipment status<select value={status} onChange={(event) => setStatus(event.target.value as ShipmentStatus)}>
          {validNext[selected.shipmentStatus].map((option) => <option key={option} value={option}>{shipmentLabels[option]}</option>)}
        </select></label>
        <label>Courier<input value={courier} onChange={(event) => setCourier(event.target.value)} maxLength={65} required={status === "shipped"} /></label>
        <label>Tracking number<input value={tracking} onChange={(event) => setTracking(event.target.value)} maxLength={100} required={status === "shipped"} /></label>
        <button type="submit" className="hz-btn hz-primary" disabled={busy}>{busy ? "Saving…" : "Update shipment"}</button>
      </form>}
    </section>}
  </>;
}
