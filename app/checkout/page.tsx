import type { Metadata } from "next";
import { CheckoutPage } from "./checkout-page";
import "../cart/commerce.css";
import { getProductBySku } from "@/lib/store";
import type { CartLine } from "@/components/cart-state";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (params.buy === undefined) return <CheckoutPage />;
  let directLines: CartLine[] = [];
  let directError = "This product or quantity is unavailable. Choose an available option from the store.";
  const quantity = params.qty === undefined ? 1 : typeof params.qty === "string" && /^\d{1,2}$/.test(params.qty) ? Number(params.qty) : 0;
  if (typeof params.buy === "string" && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(params.buy) && quantity >= 1 && quantity <= 20) {
    const product = await getProductBySku(params.buy);
    const variant = product?.variants.find(({ sku }) => sku === params.buy);
    if (product && variant && variant.stock >= quantity) {
      directLines = [{ sku: variant.sku, name: product.name, variant: variant.name, image: product.images[0], unitPrice: variant.price, quantity }];
      directError = "";
    }
  }
  return <CheckoutPage directLines={directLines} directError={directError} />;
}
