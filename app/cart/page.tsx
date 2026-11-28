import type { Metadata } from "next";
import { CartPage } from "./cart-page";
import "./commerce.css";

export const metadata: Metadata = { title: "Cart", robots: { index: false, follow: false } };

export default function Page() {
  return <CartPage />;
}
