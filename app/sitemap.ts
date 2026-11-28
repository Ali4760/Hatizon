import type { MetadataRoute } from "next";
import { matchesShopCategory, shopCategories, shopLink } from "@/lib/storefront";
import { listProducts } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = process.env.HAZITON_PUBLIC_URL;
  if (!origin) return [];

  const products = await listProducts();
  const categories = shopCategories.filter((category) => products.some((product) => matchesShopCategory(product.category, category)));
  return ["/", "/shop", ...categories.map(shopLink), ...products.map((product) => `/product/${product.slug}`)]
    .map((path) => ({ url: new URL(path, origin).toString() }));
}
