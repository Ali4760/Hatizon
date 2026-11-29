import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductCard } from "@/components/product-card";
import { DeliveryEstimator, ProductDescription, ProductGallery, ProductPurchase } from "@/components/product-detail";
import { getDeliveryZones, getOtherCityDelivery } from "@/lib/delivery";
import { getProduct, listProducts } from "@/lib/store";
import { shopLink } from "@/lib/storefront";

export const dynamic = "force-dynamic";
const findProduct = cache(getProduct);
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await findProduct(slug);
  if (!product) return { title: "Product unavailable" };
  return {
    title: product.name,
    description: product.description.slice(0, 180),
    ...(process.env.HAZITON_PUBLIC_URL ? { alternates: { canonical: `/product/${product.slug}` } } : {}),
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await findProduct(slug);
  if (!product) notFound();

  const related = (await listProducts()).filter((item) => item.category === product.category && item.id !== product.id).slice(0, 4);
  const zoneList = getDeliveryZones();
  const specifications = Object.entries(product.specs);
  const origin = process.env.HAZITON_PUBLIC_URL;
  const structuredProduct = origin && product.images.length ? {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images.map((image) => new URL(image, origin).toString()),
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      url: new URL(`/product/${product.slug}`, origin).toString(),
      sku: variant.sku,
      price: (variant.price / 100).toFixed(2),
      priceCurrency: "PKR",
      availability: `https://schema.org/${variant.stock > 0 ? "InStock" : "OutOfStock"}`,
    })),
  } : null;

  return (
    <main className="store-container detail-page">
      {structuredProduct && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredProduct).replace(/</g, "\\u003c") }} />}
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><Link href={shopLink(product.category)}>{product.category}</Link><span aria-hidden="true">/</span><span aria-current="page">{product.name}</span></nav>
      <div className="product-detail-grid">
        <ProductGallery name={product.name} images={product.images} />
        <div className="detail-main">
          <Link href={shopLink(product.category)} className="detail-category">{product.category}</Link>
          <h1>{product.name}</h1>
          <ProductPurchase name={product.name} variants={product.variants} image={product.images[0]} />
          <ProductDescription description={product.description} />
          <DeliveryEstimator zones={zoneList} otherCity={getOtherCityDelivery()} freeDelivery={product.freeDelivery} />
          <p className="detail-warranty"><ShieldCheck size={20} aria-hidden="true" /><span>{product.warranty} <Link href="/help/returns">Returns and warranty</Link></span></p>
        </div>
      </div>
      {specifications.length > 0 && <section className="product-specs" aria-labelledby="specifications">
        <h2 id="specifications">Specifications</h2><dl>{specifications.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      </section>}
      {related.length > 0 && <section className="related-products" aria-labelledby="related"><h2 id="related">More in {product.category}</h2><div className="product-grid">{related.map((item) => <ProductCard product={item} key={item.id} />)}</div></section>}
    </main>
  );
}
