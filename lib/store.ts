import { randomUUID } from "node:crypto";
import type { Product, ProductInput, ProductStatus } from "./commerce";
import { invalidateCatalogCache, runCached } from "./catalog-cache";
import { catalogBackend, type StoredProduct } from "./catalog-db";
import { asRecord, isUuid, StoreError, textField, wholeNumber } from "./store-errors";
import { catalogImageUrl } from "./product-images";
import { categoryLabel, discountPercent, discountedPrice } from "./catalog-policy";
import { getPromotionSettings } from "./promotions";

const readCatalog = async () => (await catalogBackend()).list();
const cachedCatalog = () => runCached("catalog-products", readCatalog);
const cachedPromotions = () => runCached("catalog-promotions", getPromotionSettings);

function toProduct(row: StoredProduct, scope: "public" | "admin", promotions?: Awaited<ReturnType<typeof getPromotionSettings>>): Product {
  const percent = promotions ? discountPercent({ category: row.category, discountPercent: row.discountPercent }, promotions) : 0;
  return {
    id: row.id, slug: row.slug, name: row.name, category: row.category, description: row.description,
    images: row.images, specs: row.specs, warranty: row.warranty, status: row.status,
    searchKeywords: row.searchKeywords, discountPercent: row.discountPercent, freeDelivery: row.freeDelivery,
    variants: row.variants.map((variant) => ({
      id: variant.id, sku: variant.sku, name: variant.name, price: variant.price, stock: variant.stock,
      ...(scope === "admin" && variant.sourceSku ? { sourceSku: variant.sourceSku } : {}),
      ...(percent ? { originalPrice: variant.price, price: discountedPrice(variant.price, percent), discountPercent: percent } : {}),
    })),
    ...(scope === "admin" ? { source: row.source, sourceId: row.sourceId, sourceUrl: row.sourceUrl } : {}),
  };
}

async function publicProducts() {
  const [rows, promotions] = await Promise.all([cachedCatalog(), cachedPromotions()]);
  return rows.filter((row) => row.status === "published").map((row) => toProduct(row, "public", promotions));
}

export async function listProducts() {
  return publicProducts();
}

export async function getProduct(slug: string) {
  return (await publicProducts()).find((product) => product.slug === slug) ?? null;
}

export async function getProductBySku(sku: string) {
  return (await publicProducts()).find((product) => product.variants.some((variant) => variant.sku === sku)) ?? null;
}

export async function listAdminProducts() {
  return (await (await catalogBackend()).list()).map((row) => toProduct(row, "admin"));
}

export async function listPublishedCategories() {
  const seen = new Set<string>();
  return (await publicProducts()).map(({ category }) => categoryLabel(category)).sort().filter((category) => {
    const key = category.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function getAdminProduct(id: string) {
  if (!isUuid(id)) throw new StoreError("Product not found", 404);
  const row = (await (await catalogBackend()).list()).find((product) => product.id === id);
  if (!row) throw new StoreError("Product not found", 404);
  return toProduct(row, "admin");
}

const validStatus = new Set<ProductStatus>(["draft", "published", "archived"]);

function assetPath(value: unknown) {
  const image = catalogImageUrl(textField(value, "Image URL", 2048));
  if (!image) throw new StoreError("Use a Hatizon photo or an approved Markaz image link");
  return image;
}

function validateProduct(input: unknown): ProductInput {
  const value = asRecord(input, "Product data is required");
  const slug = textField(value.slug, "Product slug", 100);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new StoreError("Use a lowercase URL slug with hyphens");
  const status = value.status as ProductStatus;
  if (!validStatus.has(status)) throw new StoreError("Choose a valid product status");
  if (!Array.isArray(value.images) || value.images.length > 12) throw new StoreError("Use up to 12 product images");
  if (!Array.isArray(value.variants) || value.variants.length > 40) throw new StoreError("Use up to 40 variants");

  const description = textField(value.description, "Description", 8000, status === "published");
  const images = Array.from(new Set(value.images.map(assetPath)));
  if (status === "published" && (!images.length || !value.variants.length)) {
    throw new StoreError("Add an image and a sellable variant before publishing");
  }

  const specFields = Object.entries(asRecord(value.specs ?? {}, "Enter specifications as label and value pairs"));
  if (specFields.length > 40) throw new StoreError("Use up to 40 specifications");
  const specs = Object.fromEntries(specFields.map(([key, entry]) => [
    textField(key, "Specification label", 80), textField(entry, "Specification value", 500),
  ]));

  const source = textField(value.source, "Supplier", 80, false) || undefined;
  const sourceId = textField(value.sourceId, "Supplier product ID", 200, false) || undefined;
  const sourceUrl = textField(value.sourceUrl, "Product source URL", 1500, false) || undefined;
  const keywords = value.searchKeywords ?? [];
  if (!Array.isArray(keywords) || keywords.length > 30) throw new StoreError("Use up to 30 search keywords.");
  const searchKeywords = [...new Set(keywords.map((keyword) => textField(keyword, "Search keyword", 80)))];
  const productDiscount = wholeNumber(value.discountPercent ?? 0, "Product discount percentage", 0, 99);
  if (value.freeDelivery !== undefined && typeof value.freeDelivery !== "boolean") throw new StoreError("Choose whether this product has free delivery.");
  if (sourceId && !source) throw new StoreError("Enter a supplier for the supplier product ID");
  if (sourceUrl) {
    const url = URL.parse(sourceUrl);
    if (!url || url.protocol !== "https:" || url.username || url.password) throw new StoreError("Use an HTTPS supplier reference URL");
  }

  const variants = value.variants.map((item, index) => {
    const variant = asRecord(item, `Variant ${index + 1} is invalid`);
    const id = textField(variant.id, "Variant ID", 36, false) || undefined;
    if (id && !isUuid(id)) throw new StoreError("Variant ID is invalid");
    const sku = textField(variant.sku, "SKU", 80);
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(sku)) throw new StoreError("SKUs must use letters, numbers, dots, hyphens, or underscores");
    return {
      id, sku, name: textField(variant.name, "Variant name", 120),
      price: wholeNumber(variant.price, "Variant price in paisa", 1, 100_000_000),
      stock: wholeNumber(variant.stock, "Variant stock", 0, 1_000_000),
      sourceSku: textField(variant.sourceSku, "Supplier SKU", 160, false) || undefined,
    };
  });
  if (new Set(variants.map(({ sku }) => sku)).size !== variants.length) throw new StoreError("Each variant must have a different SKU");

  return {
    slug, status, description, images, specs, variants, source, sourceId, sourceUrl, searchKeywords,
    discountPercent: productDiscount, freeDelivery: value.freeDelivery === true,
    name: textField(value.name, "Product name", 160), category: categoryLabel(textField(value.category, "Category", 80)),
    warranty: textField(value.warranty, "Warranty summary", 500, status === "published"),
  };
}

function conflict(message = "A product already uses this URL slug, SKU, or supplier ID") {
  return new StoreError(message, 409);
}

function buildStored(product: ProductInput, others: StoredProduct[], previous?: StoredProduct): StoredProduct {
  if (others.some((row) => row.slug === product.slug)) throw conflict();
  if (product.source && product.sourceId && others.some((row) => row.source === product.source && row.sourceId === product.sourceId)) throw conflict();
  const takenSkus = new Set(others.flatMap((row) => row.variants.map((variant) => variant.sku)));
  if (product.variants.some((variant) => takenSkus.has(variant.sku))) throw conflict();

  const existing = previous?.variants ?? [];
  const kept = new Set<string>();
  const variants = product.variants.map((variant) => {
    const match = variant.id ? existing.find((row) => row.id === variant.id) : existing.find((row) => row.sku === variant.sku);
    if (variant.id && !match) throw new StoreError("A variant does not belong to this product", 409);
    const id = match?.id ?? randomUUID();
    if (kept.has(id)) throw new StoreError("A variant was submitted more than once");
    kept.add(id);
    return { id, sku: variant.sku, name: variant.name, price: variant.price, stock: variant.stock, sourceSku: variant.sourceSku };
  });

  const now = new Date().toISOString();
  return {
    id: previous?.id ?? randomUUID(), slug: product.slug, name: product.name, category: product.category,
    description: product.description, images: product.images, specs: product.specs, warranty: product.warranty,
    status: product.status, source: product.source, sourceId: product.sourceId, sourceUrl: product.sourceUrl,
    searchKeywords: product.searchKeywords ?? [], discountPercent: product.discountPercent ?? 0,
    freeDelivery: product.freeDelivery ?? false, sortPosition: previous?.sortPosition ?? Date.now(),
    createdAt: previous?.createdAt ?? now, updatedAt: now, variants,
  };
}

export async function saveProduct(input: unknown, id?: string) {
  if (id && !isUuid(id)) throw new StoreError("Product not found", 404);
  const product = validateProduct(input);
  const backend = await catalogBackend();
  const rows = await backend.list();
  const previous = id ? rows.find((row) => row.id === id) : undefined;
  if (id && !previous) throw new StoreError("Product not found", 404);
  const stored = buildStored(product, rows.filter((row) => row.id !== id), previous);
  await backend.put(stored);
  await invalidateCatalogCache();
  return toProduct(stored, "admin");
}

function asInput(row: StoredProduct, status: ProductStatus): ProductInput {
  return {
    slug: row.slug, name: row.name, category: row.category, description: row.description, images: row.images,
    specs: row.specs, warranty: row.warranty, status, source: row.source, sourceId: row.sourceId, sourceUrl: row.sourceUrl,
    searchKeywords: row.searchKeywords, discountPercent: row.discountPercent, freeDelivery: row.freeDelivery,
    variants: row.variants,
  };
}

// Publishes several finished drafts together. Products missing a required detail are reported and left as drafts.
export async function publishProducts(ids: unknown) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((id) => typeof id === "string" && isUuid(id))) {
    throw new StoreError("Choose between 1 and 50 products to publish");
  }
  const backend = await catalogBackend();
  const rows = await backend.list();
  const published: string[] = [];
  const failed: Array<{ name: string; error: string }> = [];
  for (const id of new Set(ids as string[])) {
    const row = rows.find((product) => product.id === id);
    if (!row) { failed.push({ name: "Unknown product", error: "Product not found" }); continue; }
    try {
      const checked = validateProduct(asInput(row, "published"));
      await backend.put(buildStored(checked, rows.filter((other) => other.id !== id), row));
      published.push(row.name);
    } catch (error) {
      failed.push({ name: row.name, error: error instanceof StoreError ? error.message : "Could not publish this product" });
    }
  }
  if (published.length) await invalidateCatalogCache();
  return { published, failed };
}

export async function deleteProduct(id: string) {
  if (!isUuid(id)) throw new StoreError("Product not found", 404);
  const backend = await catalogBackend();
  const existing = (await backend.list()).find((row) => row.id === id);
  if (!existing) throw new StoreError("Product not found", 404);
  await backend.remove(id);
  await invalidateCatalogCache();
  return { id, name: existing.name };
}

export async function batchUpdateProducts(action: unknown, ids: unknown) {
  if (action !== "publish" && action !== "draft" && action !== "delete") {
    throw new StoreError("Choose a valid product action");
  }
  if (action === "publish") return { ...await publishProducts(ids), count: 0 };
  if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((id) => typeof id === "string" && isUuid(id))) {
    throw new StoreError("Choose between 1 and 50 products");
  }
  const backend = await catalogBackend();
  const rows = await backend.list();
  let count = 0;
  for (const id of new Set(ids as string[])) {
    const row = rows.find((product) => product.id === id);
    if (!row) continue;
    if (action === "delete") {
      await backend.remove(id);
      count += 1;
    } else if (row.status !== "draft") {
      await backend.put({ ...row, status: "draft", updatedAt: new Date().toISOString() });
      count += 1;
    }
  }
  if (count) await invalidateCatalogCache();
  return { count, published: [] as string[], failed: [] as Array<{ name: string; error: string }> };
}

export async function importProductDrafts(products: ProductInput[], options: { fillMissingImages?: boolean } = {}): Promise<{ created: number; skipped: number; imagesUpdated: number }> {
  if (products.length > 50) throw new StoreError("Import up to 50 products per file");
  const backend = await catalogBackend();
  const rows = await backend.list();
  let created = 0;
  let skipped = 0;
  let imagesUpdated = 0;
  for (const entry of products) {
    const product = validateProduct({ ...entry, status: "draft" });
    const existing = rows.find((row) => row.slug === product.slug ||
      (product.source && product.sourceId && row.source === product.source && row.sourceId === product.sourceId));
    if (existing) {
      if (options.fillMissingImages && product.source === "markaz" && existing.source === product.source &&
          existing.sourceId === product.sourceId && product.images.length) {
        const merged = [...new Set([...existing.images, ...product.images])].slice(0, 12);
        if (merged.length > existing.images.length) {
          existing.images = merged;
          existing.updatedAt = new Date().toISOString();
          await backend.put(existing);
          imagesUpdated += 1;
        } else skipped += 1;
      } else skipped += 1;
      continue;
    }
    try {
      const stored = buildStored(product, rows);
      await backend.put(stored);
      rows.push(stored);
      created += 1;
    } catch (error) {
      if (error instanceof StoreError && error.status === 409) skipped += 1;
      else throw error;
    }
  }
  if (created || imagesUpdated) await invalidateCatalogCache();
  return { created, skipped, imagesUpdated };
}
