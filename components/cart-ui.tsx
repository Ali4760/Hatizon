import { Package } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatPkr as formatPrice } from "@/lib/commerce";
import { catalogImageUrl } from "@/lib/product-images";

export const RECENT_ORDER_KEY = "haziton-recent-order";
export const CHECKOUT_ATTEMPT_KEY = "haziton-checkout-attempt";
export const DELIVERY_CITY_KEY = "haziton-delivery-city";
export { formatPrice };

export function readDeliveryCity() {
  try {
    return window.sessionStorage.getItem(DELIVERY_CITY_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberDeliveryCity(city: string) {
  try {
    window.sessionStorage.setItem(DELIVERY_CITY_KEY, city);
  } catch {
    // Delivery selection still works without browser storage.
  }
}

export function CheckoutBreadcrumb({ page }: { page: string }) {
  return (
    <nav className="commerce-breadcrumb" aria-label="Breadcrumb">
      <Link href="/">Home</Link><span aria-hidden="true">/</span>
      <span aria-current="page">{page}</span>
    </nav>
  );
}

export function OrderTotals({ subtotal, discount, shipping, tax, total, estimate }: {
  subtotal: number;
  shipping?: number;
  tax?: number;
  total?: number;
  estimate?: boolean;
  discount?: number;
}) {
  return (
    <dl className="commerce-totals">
      <div><dt>{total === undefined ? "Estimated subtotal" : "Subtotal"}</dt><dd>{formatPrice(subtotal)}</dd></div>
      {Boolean(discount && discount > 0) && <div className="commerce-discount"><dt>Discount</dt><dd>−{formatPrice(discount!)}</dd></div>}
      <div><dt>Delivery</dt><dd>{shipping === undefined ? "Calculated at checkout" : shipping === 0 ? "Free" : formatPrice(shipping)}</dd></div>
      {tax !== undefined && tax > 0 && <div><dt>Tax</dt><dd>{formatPrice(tax)}</dd></div>}
      {total !== undefined && <div className="commerce-total"><dt>{estimate ? "Estimated total" : "Total"}</dt><dd>{formatPrice(total)}</dd></div>}
    </dl>
  );
}

export function CommerceNote({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={error ? "commerce-note commerce-note-error" : "commerce-note"} role={error ? "alert" : "status"}>{children}</div>;
}

export function CommerceProductImage({ image }: { image?: string | null }) {
  const source = catalogImageUrl(image);

  return (
    <span className="commerce-product-image" aria-hidden="true">
      {source ? <img src={source} alt="" width={84} height={84} loading="lazy" referrerPolicy="no-referrer" /> : <Package size={27} />}
    </span>
  );
}

export function EmptyCart() {
  return (
    <section className="commerce-panel commerce-empty">
      <Package size={38} strokeWidth={1.5} aria-hidden="true" />
      <h2>Your cart is empty</h2>
      <Link href="/shop" className="commerce-button commerce-button-primary">Shop products</Link>
    </section>
  );
}
