import type { Metadata } from "next";
import { cookies } from "next/headers";
import { listOrdersForGuest } from "@/lib/cod-orders";
import { guestCookieName, readGuestToken } from "@/lib/guest-auth";
import { OrdersView } from "./orders-view";
import "../cart/commerce.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My orders",
  robots: { index: false, follow: false },
};

export default async function OrdersPage() {
  const cookieStore = await cookies();
  const session = readGuestToken(cookieStore.get(guestCookieName)?.value);
  const initialOrders = session ? await listOrdersForGuest(session.cid) : [];
  const initialProfile = session ? { name: session.name, phone: session.phone } : null;

  return <OrdersView initialOrders={initialOrders} initialProfile={initialProfile} />;
}
