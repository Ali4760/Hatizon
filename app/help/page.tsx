import type { Metadata } from "next";
import Link from "next/link";
import { defaultWhatsAppNumber, whatsAppChatUrl } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Help" };

export default function HelpPage() {
  const chatUrl = whatsAppChatUrl(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || defaultWhatsAppNumber);
  return (
    <main className="store-container support-page">
      <h1 className="display-title">Hatizon help</h1>
      <p>Find delivery information, warranty details, or message us on WhatsApp.</p>
      <Link className="store-button store-button-primary" href="/track">Track an order</Link>
      <a className="store-button store-button-quiet" href={chatUrl} target="_blank" rel="noopener noreferrer">Message on WhatsApp</a>
      <Link className="store-button store-button-quiet" href="/help/contact">Contact</Link>
      <Link className="store-button store-button-quiet" href="/help/delivery">Delivery</Link>
      <Link className="store-button store-button-quiet" href="/help/returns">Returns and warranty</Link>
    </main>
  );
}
