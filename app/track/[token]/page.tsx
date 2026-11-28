import type { Metadata } from "next";
import { OrderPage } from "./order-page";
import "../../cart/commerce.css";

export const metadata: Metadata = {
  title: "Order status",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <OrderPage token={token} />;
}
