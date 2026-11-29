import { ShieldCheck, Truck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { HeroCarousel, type HeroSlide } from "@/components/hero-carousel";
import type { HeroSettings, Product } from "@/lib/commerce";
import { ProductCard } from "@/components/product-card";
import { getCachedHeroSettings } from "@/lib/hero";
import { listProducts } from "@/lib/store";
import { gymCategoryName, matchesShopCategory, storeCategories, techCategoryName, shopLink } from "@/lib/storefront";

export const dynamic = "force-dynamic";

const campaignImages: Record<string, string> = {
  "whey-protein": "/products/training-fuel-hero.webp",
  "padded-lifting-belt": "/products/lifting-gear-hero.webp",
  "pulse-nc-headphones": "/products/hero.webp",
};

function productSlide(product: Product): HeroSlide {
  const available = product.variants.filter(({ stock }) => stock > 0);
  const prices = (available.length ? available : product.variants).map(({ price }) => price);
  const price = prices.length ? Math.min(...prices) : undefined;
  return {
    id: product.id,
    name: product.name,
    href: `/product/${encodeURIComponent(product.slug)}`,
    image: campaignImages[product.slug] ?? product.images[0],
    campaignImage: Boolean(campaignImages[product.slug]),
    price,
    fromPrice: price !== undefined && prices.some((amount) => amount !== price),
  };
}

function autoSlides(products: Product[]): HeroSlide[] {
  const available = products.filter((product) => product.images.length && product.variants.some(({ stock }) => stock > 0));
  const gym = available.filter((product) => matchesShopCategory(product.category, gymCategoryName));
  const tech = available.filter((product) => matchesShopCategory(product.category, techCategoryName));
  const mixed: Product[] = [];
  for (let position = 0; position < Math.max(gym.length, tech.length); position++) {
    if (gym[position]) mixed.push(gym[position]);
    if (tech[position]) mixed.push(tech[position]);
  }
  return mixed.slice(0, 8).map(productSlide);
}

function buildHeroSlides(products: Product[], hero: HeroSettings): HeroSlide[] {
  if (hero.mode === "custom") {
    const byId = new Map(products.map((product) => [product.id, product]));
    const customBanners: HeroSlide[] = hero.banners.map((banner) => ({
      id: banner.id,
      name: banner.title,
      subtitle: banner.subtitle,
      href: banner.linkUrl,
      image: banner.image,
      campaignImage: true,
    }));
    const featuredProducts: HeroSlide[] = hero.productIds
      .map((id) => byId.get(id))
      .filter((product): product is Product => Boolean(product && product.images.length))
      .map(productSlide);
    const combined = [...customBanners, ...featuredProducts];
    if (combined.length) return combined;
  }
  return autoSlides(products);
}

export default async function Home() {
  const [products, hero] = await Promise.all([listProducts(), getCachedHeroSettings()]);
  const slides = buildHeroSlides(products, hero);
  const extraCategories = Array.from(new Set(products.map(({ category }) => category)))
    .filter((name) => !storeCategories.some((category) => category.name.toLowerCase() === name.toLowerCase()) && name !== gymCategoryName && name !== techCategoryName);

  return (
    <main className="store-container home-main">
      <section className="store-hero" aria-label="Featured products and banners">
        {slides.length ? <HeroCarousel slides={slides} /> : (
          <div className="hero-art">
            <Image src="/products/training-fuel-hero.webp" alt="Hatizon gym and tech essentials" fill preload sizes="(max-width: 650px) 96vw, 1216px" />
          </div>
        )}
      </section>

      {[gymCategoryName, techCategoryName, ...extraCategories].map((collection) => {
        const items = products.filter((product) => matchesShopCategory(product.category, collection)).slice(0, 8);
        return items.length > 0 && <section key={collection} className="home-section" aria-label={collection}>
          <div className="section-heading"><h2>{collection}</h2><Link href={shopLink(collection)}>View all</Link></div>
          <div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        </section>;
      })}

      <aside className="store-service-strip" aria-label="Delivery and support">
        <Link href="/help/delivery"><Truck size={24} aria-hidden="true" /><span><strong>Cash on Delivery across Pakistan</strong><small>See delivery coverage and estimated arrival.</small></span></Link>
        <Link href="/help/returns"><ShieldCheck size={24} aria-hidden="true" /><span><strong>Returns and warranty</strong><small>See what’s covered and how to get help.</small></span></Link>
      </aside>
    </main>
  );
}
