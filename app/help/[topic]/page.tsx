import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPkr } from "@/lib/commerce";
import { getDeliveryZones, getOtherCityDelivery, isLocalPreview } from "@/lib/delivery";
import { defaultWhatsAppNumber, whatsAppChatUrl } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const headings = {
  contact: "Contact Hatizon",
  delivery: "Delivery",
  returns: "Returns and warranty",
  privacy: "Privacy",
  terms: "Store terms",
};

type Props = { params: Promise<{ topic: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { topic } = await params;
  return { title: headings[topic as keyof typeof headings] || "Help" };
}

export default async function HelpTopic({ params }: Props) {
  const { topic } = await params;
  if (!Object.hasOwn(headings, topic)) notFound();
  const title = headings[topic as keyof typeof headings];
  const email = process.env.HAZITON_SUPPORT_EMAIL;
  const chatUrl = whatsAppChatUrl(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || defaultWhatsAppNumber);
  const zones = topic === "delivery" ? Object.entries(getDeliveryZones()) : [];
  const otherCity = topic === "delivery" ? getOtherCityDelivery() : undefined;
  return (
    <main className="store-container support-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/help">Help</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>
      <article>
        <h1 className="display-title">{title}</h1>
        {topic === "contact" && <>
          <p>Message Hatizon directly on WhatsApp for product questions, delivery charges, and order confirmation.</p>
          {email && <p>Or email <a href={`mailto:${email}`}>{email}</a> with what you need help with.</p>}
          <a className="store-button store-button-primary" href={chatUrl} target="_blank" rel="noopener noreferrer">Message on WhatsApp</a>
        </>}
        {topic === "delivery" && <>
          <p>{isLocalPreview() ? "Delivery rates and arrival windows below are for preview orders." : zones.length || otherCity ? "Enter your city on a product page or in your cart to estimate delivery." : "Delivery charges and arrival windows across Pakistan are confirmed on WhatsApp when you place your order."}</p>
          {(zones.length > 0 || Boolean(otherCity)) && <ul className="support-cities">
            {zones.map(([city, zone]) => <li key={city}><strong>{city}</strong><span>{formatPkr(zone.price)} · {zone.estimate}</span></li>)}
            {otherCity && <li><strong>Other cities</strong><span>{formatPkr(otherCity.price)} · {otherCity.estimate}</span></li>}
          </ul>}
          <a className="store-button store-button-quiet" href={chatUrl} target="_blank" rel="noopener noreferrer">Ask about delivery on WhatsApp</a>
        </>}
        {topic === "returns" && <>
          <p>See the product page for model-specific warranty details. For an incorrect, damaged, or faulty item, keep the packaging and contact Hatizon on WhatsApp for return instructions.</p>
          <p>Return windows and warranty coverage are confirmed with your order on WhatsApp.</p>
          <Link className="store-button store-button-quiet" href="/help/contact">Contact</Link>
        </>}
        {topic === "privacy" && <>
          <p>The storefront saves your cart items in this browser only. When you tap Order on WhatsApp, your browser opens WhatsApp with your selected items and any delivery details you entered.</p>
          <p>Hatizon does not store customer payment details on this website.</p>
        </>}
        {topic === "terms" && <>
          <p>Catalog prices are shown in PKR. Product availability, delivery charges, and payment method are confirmed with you on WhatsApp before dispatch.</p>
          <p>See each product page for model-specific warranty summaries.</p>
        </>}
      </article>
    </main>
  );
}
