import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { type Product } from "@/lib/commerce";
import { listProducts, listPublishedCategories } from "@/lib/store";
import { matchesShopCategory, shopCategories, shopLink } from "@/lib/storefront";
import { searchScore } from "@/lib/catalog-policy";

export const dynamic = "force-dynamic";
const pageSize = 12;

type CatalogParams = Record<string, string | string[] | undefined>;

function readParam(params: CatalogParams, name: string) {
  const value = params[name];
  return typeof value === "string" ? value.trim() : "";
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogParams> }): Promise<Metadata> {
  const params = await searchParams;
  const requestedCategory = readParam(params, "category").slice(0, 80);
  const category = [...shopCategories, ...await listPublishedCategories()].find((name) => name.toLowerCase() === requestedCategory.toLowerCase());
  const isFiltered = ["q", "stock", "sort", "page"].some((name) => Boolean(readParam(params, name)));
  if (!process.env.HAZITON_PUBLIC_URL || isFiltered) return { title: category ?? "Shop", robots: { index: false, follow: Boolean(process.env.HAZITON_PUBLIC_URL) } };
  return { title: category ?? "Shop", alternates: { canonical: shopLink(category) } };
}

function price(product: Product) {
  const available = product.variants.filter((variant) => variant.stock > 0);
  return Math.min(...(available.length ? available : product.variants).map((variant) => variant.price));
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  const params = await searchParams;
  const query = readParam(params, "q").slice(0, 100);
  const category = readParam(params, "category");
  const sort = readParam(params, "sort");
  const inStock = readParam(params, "stock") === "1";
  const currentPage = Math.min(100000, Math.max(1, Number.parseInt(readParam(params, "page"), 10) || 1));
  const products = await listProducts();
  const categories = Array.from(new Set([...shopCategories, ...products.map((item) => item.category)]));
  const selectedCategory = categories.find((item) => item.toLowerCase() === category.toLowerCase()) ?? "";
  const matching = products.filter((product) => {
    if (selectedCategory && !matchesShopCategory(product.category, selectedCategory)) return false;
    if (inStock && !product.variants.some((variant) => variant.stock > 0)) return false;
    return searchScore(product, query) > 0;
  });

  if (query && !sort) matching.sort((a, b) => searchScore(b, query) - searchScore(a, query));

  if (sort === "price-low") matching.sort((a, b) => price(a) - price(b));
  if (sort === "price-high") matching.sort((a, b) => price(b) - price(a));
  if (sort === "name") matching.sort((a, b) => a.name.localeCompare(b.name));

  const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
  const page = Math.min(totalPages, currentPage);
  const visible = matching.slice((page - 1) * pageSize, page * pageSize);
  const title = query ? `Results for “${query}”` : selectedCategory || "Shop all products";

  function pageLink(index: number) {
    const next = new URLSearchParams();
    if (query) next.set("q", query);
    if (selectedCategory) next.set("category", selectedCategory);
    if (sort) next.set("sort", sort);
    if (inStock) next.set("stock", "1");
    if (index > 1) next.set("page", String(index));
    return next.size ? `/shop?${next}` : "/shop";
  }

  return (
    <main className="store-container catalog-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Shop</span></nav>
      <h1 className="display-title">{title}</h1>
      <form className="catalog-toolbar" action="/shop" aria-label="Filter products">
        <label className="catalog-query">Search<input name="q" type="search" maxLength={100} defaultValue={query} placeholder="Name, feature, or model" /></label>
        <label className="catalog-control">Category<select name="category" defaultValue={selectedCategory}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="catalog-control">Sort<select name="sort" defaultValue={sort}><option value="">Featured</option><option value="price-low">Price low to high</option><option value="price-high">Price high to low</option><option value="name">Name A to Z</option></select></label>
        <label className="catalog-stock"><input type="checkbox" name="stock" value="1" defaultChecked={inStock} /> In stock</label>
        <button className="store-button store-button-primary" type="submit">Apply filters</button>
      </form>
      <p className="catalog-results">{matching.length} {matching.length === 1 ? "product" : "products"}</p>
      {visible.length ? (
        <div className="product-grid">{visible.map((product, index) => <ProductCard key={product.id} product={product} preload={index === 0} />)}</div>
      ) : (
        <div className="catalog-empty"><h2>No products found</h2><p>Try another search or clear your filters.</p><Link href="/shop" className="store-button store-button-quiet">Clear filters</Link></div>
      )}
      {totalPages > 1 && <nav className="catalog-pagination" aria-label="Product pages">
        {page > 1 && <Link href={pageLink(page - 1)} className="store-button store-button-quiet">Previous</Link>}
        <span>Page {page} of {totalPages}</span>
        {page < totalPages && <Link href={pageLink(page + 1)} className="store-button store-button-quiet">Next</Link>}
      </nav>}
    </main>
  );
}
