import { CheckCircle2, Clock, MapPin, Package, Truck, XCircle } from "lucide-react";
import { normalizeOrderStatus, ORDER_MILESTONES, ORDER_STATUS_LABELS, type CodOrderStatus } from "@/lib/commerce";

export function OrderStatusBadge({ status }: { status: CodOrderStatus | string }) {
  const normalized = normalizeOrderStatus(status);
  const className =
    normalized === "delivered"
      ? "commerce-order-status commerce-order-status-success"
      : normalized === "cancelled"
        ? "commerce-order-status commerce-order-status-error"
        : normalized === "out_for_delivery"
          ? "commerce-order-status commerce-order-status-active"
          : "commerce-order-status";

  return (
    <span className={className}>
      {normalized === "delivered" ? (
        <CheckCircle2 size={16} aria-hidden="true" />
      ) : normalized === "cancelled" ? (
        <XCircle size={16} aria-hidden="true" />
      ) : normalized === "out_for_delivery" ? (
        <MapPin size={16} aria-hidden="true" />
      ) : normalized === "in_transit" ? (
        <Truck size={16} aria-hidden="true" />
      ) : normalized === "packed" ? (
        <Package size={16} aria-hidden="true" />
      ) : (
        <Clock size={16} aria-hidden="true" />
      )}
      {ORDER_STATUS_LABELS[normalized]}
    </span>
  );
}

export function OrderMilestoneSteps({ status }: { status: CodOrderStatus | string }) {
  const normalized = normalizeOrderStatus(status);
  if (normalized === "cancelled") return null;
  const stepIndex = ORDER_MILESTONES.findIndex((step) => step.key === normalized);

  return (
    <ol className="commerce-track-steps" aria-label="Order milestones">
      {ORDER_MILESTONES.map((step, index) => (
        <li
          key={step.key}
          className={index <= stepIndex ? (index === stepIndex ? "done current" : "done") : ""}
        >
          <strong>{step.label}</strong>
        </li>
      ))}
    </ol>
  );
}
