import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPkr } from "@/lib/commerce";
import { getDeliveryZones, getOtherCityDelivery, isLocalPreview } from "@/lib/delivery";

export const dynamic = "force-dynamic";

const headings = {
  contact: "Contact Haziton",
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
  const zones = topic === "delivery" ? Object.entries(getDeliveryZones()) : [];
  const otherCity = topic === "delivery" ? getOtherCityDelivery() : undefined;
  return (
    <main className="store-container support-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/help">Help</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>
      <article>
        <h1 className="display-title">{title}</h1>
        {topic === "contact" && <>
          {email ? <p>Email <a href={`mailto:${email}`}>{email}</a> with your order reference and what you need help with.</p> : <p>The store’s support address will be available when ordering opens.</p>}
          <p>Keep card numbers, security codes, and wallet PINs private.</p>
          <Link className="store-button store-button-primary" href="/track">Track an order</Link>
        </>}
        {topic === "delivery" && <>
          <p>{isLocalPreview() ? "Delivery rates and arrival windows below are for preview orders. The live courier service and pricing are pending confirmation." : "Enter your city on a product page or at checkout to see the delivery cost and estimated arrival."}</p>
          {zones.length || otherCity ? <ul className="support-cities">
            {zones.map(([city, zone]) => <li key={city}><strong>{city}</strong><span>{formatPkr(zone.price)} · {zone.estimate}</span></li>)}
            {otherCity && <li><strong>Other cities</strong><span>{formatPkr(otherCity.price)} · {otherCity.estimate}</span></li>}
          </ul> : <p>Delivery areas are currently unavailable.</p>}
          <Link className="store-button store-button-quiet" href="/track">Track an order</Link>
        </>}
        {topic === "returns" && <>
          <p>See the product page for model-specific warranty details. For an incorrect, damaged, or faulty item, keep the order reference and packaging and contact Haziton for return instructions.</p>
          <p>Return windows, exclusions, and refund processing terms will be published before live ordering opens.</p>
          <Link className="store-button store-button-quiet" href="/help/contact">Contact</Link>
        </>}
        {topic === "privacy" && <>
          <p>The storefront saves cart items in this browser. Checkout requests contact and delivery information to create an order, arrange fulfillment, and help with support. In the preview, use fictional contact information.</p>
          <p>Haziton’s full privacy policy, including data retention and third-party services, will be published before live ordering opens.</p>
        </>}
        {topic === "terms" && <>
          <p>This is a storefront preview. Sample products, delivery estimates, and simulated payment options are for testing. Please use fictional checkout information.</p>
          <p>Final seller details, purchase terms, and warranty policies will be published before live ordering opens.</p>
        </>}
      </article>
    </main>
  );
}
