import { ShieldCheck, Truck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { HeroCarousel, type HeroSlide } from "@/components/hero-carousel";
import type { Product } from "@/lib/commerce";
import { ProductCard } from "@/components/product-card";
import { CatalogImage } from "@/components/catalog-image";
import { listProducts } from "@/lib/store";
import { gymCategoryName, matchesShopCategory, storeCategories, techCategoryName, shopLink } from "@/lib/storefront";

export const dynamic = "force-dynamic";

const campaignImages: Record<string, string> = {
  "whey-protein": "/products/training-fuel-hero.webp",
  "padded-lifting-belt": "/products/lifting-gear-hero.webp",
  "pulse-nc-headphones": "/products/hero.webp",
};

function heroSlides(products: Product[]): HeroSlide[] {
  const available = products.filter((product) => product.images.length && product.variants.some(({ stock }) => stock > 0));
  const gym = available.filter((product) => matchesShopCategory(product.category, gymCategoryName));
  const tech = available.filter((product) => matchesShopCategory(product.category, techCategoryName));
  const mixed: Product[] = [];
  for (let position = 0; position < Math.max(gym.length, tech.length); position++) {
    if (gym[position]) mixed.push(gym[position]);
    if (tech[position]) mixed.push(tech[position]);
  }
  return mixed.slice(0, 8).map((product) => {
      const prices = product.variants.filter(({ stock }) => stock > 0).map(({ price }) => price);
      const price = Math.min(...prices);
      return {
        id: product.id, name: product.name, href: `/product/${encodeURIComponent(product.slug)}`,
        image: campaignImages[product.slug] ?? product.images[0], campaignImage: Boolean(campaignImages[product.slug]),
        price, fromPrice: prices.some((amount) => amount !== price),
      };
    });
}

export default async function Home() {
  const products = await listProducts();
  const slides = heroSlides(products);
  const extraCategories = Array.from(new Set(products.map(({ category }) => category)))
    .filter((name) => !storeCategories.some((category) => category.name.toLowerCase() === name.toLowerCase()) && name !== gymCategoryName && name !== techCategoryName)
    .map((name) => ({ name, description: `Browse ${name}`, image: products.find((product) => product.category === name)?.images[0] || "/products/stand.webp" }));
  const categories = [...storeCategories, ...extraCategories];

  return (
    <main className="store-container home-main">
      <section className="store-hero" aria-labelledby="home-title">
        <div className="hero-copy">
          <h1 id="home-title">Gym & tech<br className="hero-break" /> essentials<span>.</span></h1>
          <p>Supplements and lifting gear for your workouts. Audio, wearables, and charging essentials for every day.</p>
          <div className="hero-actions">
            <Link className="store-button store-button-primary" href={shopLink(gymCategoryName)}>Shop gym products</Link>
            <Link className="store-button store-button-quiet" href={shopLink(techCategoryName)}>Shop tech products</Link>
          </div>
        </div>
        {slides.length ? <HeroCarousel slides={slides} /> : <div className="hero-art"><Image src="/products/training-fuel-hero.webp" alt="Protein tub, pre-workout, and a shaker bottle" fill preload sizes="(max-width: 650px) 94vw, 52vw" /></div>}
      </section>

      <section className="home-section" aria-labelledby="categories-title">
        <h2 id="categories-title">Shop by categories</h2>
        <div className="category-grid">
          {categories.map((category) => (
              <Link key={category.name} className="category-tile" href={shopLink(category.name)}>
                <CatalogImage className="category-photo" src={category.image} alt="" width={48} height={48} sizes="48px" />
                <span><strong>{category.name}</strong><small>{category.description}</small></span>
              </Link>
          ))}
        </div>
      </section>

      {[gymCategoryName, techCategoryName, ...extraCategories.map(({ name }) => name)].map((collection) => {
        const items = products.filter((product) => matchesShopCategory(product.category, collection)).slice(0, 4);
        return items.length > 0 && <section key={collection} className="home-section" aria-label={collection}>
          <div className="section-heading"><h2>{collection}</h2><Link href={shopLink(collection)}>View all</Link></div>
          <div className="product-grid">{items.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        </section>;
      })}

      <aside className="store-service-strip" aria-label="Delivery and support">
        <Link href="/help/delivery"><Truck size={24} aria-hidden="true" /><span><strong>Check delivery coverage</strong><small>See available cities and estimated delivery.</small></span></Link>
        <Link href="/help/returns"><ShieldCheck size={24} aria-hidden="true" /><span><strong>Returns and warranty</strong><small>See what’s covered and how to get help.</small></span></Link>
      </aside>
    </main>
  );
}
