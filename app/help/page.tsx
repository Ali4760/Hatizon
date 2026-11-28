import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Help" };

export default function HelpPage() {
  return (
    <main className="store-container support-page">
      <h1 className="display-title">Haziton help</h1>
      <p>Find delivery information or get help with an existing order.</p>
      <Link className="store-button store-button-primary" href="/track">Track an order</Link>
      <Link className="store-button store-button-quiet" href="/help/contact">Contact</Link>
      <Link className="store-button store-button-quiet" href="/help/delivery">Delivery</Link>
      <Link className="store-button store-button-quiet" href="/help/returns">Returns and warranty</Link>
    </main>
  );
}
