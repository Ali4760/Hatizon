import { randomUUID } from "node:crypto";
import type { Product, ProductInput, ProductStatus, Variant } from "./commerce";
import { db, type Sql } from "./db";
import { releaseExpiredReservations } from "./order-store";
import { asRecord, isUuid, StoreError, textField, wholeNumber } from "./store-errors";
import { catalogImageUrl } from "./product-images";
import { categoryLabel, discountPercent, discountedPrice } from "./catalog-policy";
import { getPromotionSettings } from "./promotions";

interface ProductRow {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  images: string[];
  specs: Record<string, string>;
  warranty: string;
  status: ProductStatus;
  source: string | null;
  source_id: string | null;
  source_url: string | null;
  search_keywords: string[];
  discount_percent: number;
  free_delivery: boolean;
}

interface VariantRow {
  id: string;
  product_id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
  reserved: number;
  source_sku: string | null;
  archived: boolean;
}

async function readProducts(sql: Sql, scope: "public" | "admin", slug?: string, id?: string) {
  const query = await sql.query<ProductRow>(`
    SELECT id, slug, name, category, description, images, specs, warranty, status, source, source_id, source_url,
      search_keywords, discount_percent, free_delivery
    FROM products
    WHERE ($1::boolean OR status = 'published') AND ($2::text IS NULL OR slug = $2)
      AND ($3::uuid IS NULL OR id = $3)
    ORDER BY sort_position, created_at, id`, [scope === "admin", slug ?? null, id ?? null]);
  if (!query.rows.length) return [];

  const result = await sql.query<VariantRow>(`
    SELECT id, product_id, sku, name, price, stock, reserved, source_sku, archived
    FROM variants WHERE product_id = ANY($1::uuid[]) AND NOT archived
    ORDER BY sort_position, id`, [query.rows.map((row) => row.id)]);

  const byProduct = new Map<string, Variant[]>();
  for (const row of result.rows) {
    const variants = byProduct.get(row.product_id) ?? [];
    variants.push({
      id: row.id, sku: row.sku, name: row.name, price: row.price,
      stock: scope === "public" ? row.stock - row.reserved : row.stock,
      ...(scope === "admin" && row.source_sku ? { sourceSku: row.source_sku } : {}),
    });
    byProduct.set(row.product_id, variants);
  }

  const promotions = scope === "public" ? await getPromotionSettings(sql) : null;
  return query.rows.map((row): Product => ({
    id: row.id, slug: row.slug, name: row.name, category: row.category, description: row.description,
    images: row.images, specs: row.specs, warranty: row.warranty, status: row.status,
    searchKeywords: row.search_keywords, discountPercent: row.discount_percent, freeDelivery: row.free_delivery,
    variants: (byProduct.get(row.id) ?? []).map((variant) => {
      if (!promotions) return variant;
      const percent = discountPercent({ category: row.category, discountPercent: row.discount_percent }, promotions);
      return percent ? { ...variant, originalPrice: variant.price, price: discountedPrice(variant.price, percent), discountPercent: percent } : variant;
    }),
    ...(scope === "admin" ? {
      source: row.source ?? undefined, sourceId: row.source_id ?? undefined, sourceUrl: row.source_url ?? undefined,
    } : {}),
  }));
}

export async function listProducts() {
  await releaseExpiredReservations();
  return readProducts(await db(), "public");
}

export async function getProduct(slug: string) {
  await releaseExpiredReservations();
  const [product] = await readProducts(await db(), "public", slug);
  return product ?? null;
}

export async function getProductBySku(sku: string) {
  await releaseExpiredReservations();
  const sql = await db();
  const { rows } = await sql.query<{ id: string }>(`SELECT p.id FROM products p JOIN variants v ON v.product_id = p.id
    WHERE v.sku = $1 AND NOT v.archived AND p.status = 'published' LIMIT 1`, [sku]);
  if (!rows.length) return null;
  const [product] = await readProducts(sql, "public", undefined, rows[0].id);
  return product ?? null;
}

export async function listAdminProducts() {
  return readProducts(await db(), "admin");
}

export async function listPublishedCategories() {
  const { rows } = await (await db()).query<{ category: string }>("SELECT DISTINCT category FROM products WHERE status = 'published' ORDER BY category");
  const seen = new Set<string>();
  return rows.map(({ category }) => categoryLabel(category)).filter((category) => {
    const key = category.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function getAdminProduct(id: string) {
  if (!isUuid(id)) throw new StoreError("Product not found", 404);
  const [product] = await readProducts(await db(), "admin", undefined, id);
  if (!product) throw new StoreError("Product not found", 404);
  return product;
}

const validStatus = new Set<ProductStatus>(["draft", "published", "archived"]);

function assetPath(value: unknown) {
  const image = catalogImageUrl(textField(value, "Image URL", 2048));
  if (!image) throw new StoreError("Use a Haziton photo or an approved Markaz image link");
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

async function writeProduct(sql: Sql, product: ProductInput, id?: string) {
  const productId = id ?? randomUUID();
  const common = [productId, product.slug, product.name, product.category, product.description,
    JSON.stringify(product.images), JSON.stringify(product.specs), product.warranty, product.status,
    product.source ?? null, product.sourceId ?? null, product.sourceUrl ?? null,
    JSON.stringify(product.searchKeywords || []), product.discountPercent || 0, product.freeDelivery || false];

  if (id) {
    const { rows } = await sql.query(`
      UPDATE products SET slug = $2, name = $3, category = $4, description = $5, images = $6, specs = $7,
        warranty = $8, status = $9, source = $10, source_id = $11, source_url = $12,
        search_keywords = $13, discount_percent = $14, free_delivery = $15, updated_at = now()
      WHERE id = $1 RETURNING id`, common);
    if (!rows.length) throw new StoreError("Product not found", 404);
  } else {
    await sql.query(`
      INSERT INTO products(id, slug, name, category, description, images, specs, warranty, status, source, source_id, source_url, search_keywords, discount_percent, free_delivery)
      VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`, common);
  }

  const existing = (await sql.query<VariantRow>(
    "SELECT id, product_id, sku, name, price, stock, reserved, source_sku, archived FROM variants WHERE product_id = $1 ORDER BY id FOR UPDATE",
    [productId],
  )).rows;
  const kept = new Set<string>();
  const changes = [];
  for (const [position, variant] of product.variants.entries()) {
    const previous = variant.id ? existing.find((row) => row.id === variant.id) : existing.find((row) => row.sku === variant.sku);
    if (variant.id && !previous) throw new StoreError("A variant does not belong to this product", 409);
    const variantId = previous?.id ?? randomUUID();
    if (kept.has(variantId)) throw new StoreError("A variant was submitted more than once");
    kept.add(variantId);
    if (previous && variant.stock < previous.reserved) throw new StoreError(`Stock for ${variant.sku} is below units committed to orders`, 409);

    const fields = [variantId, productId, variant.sku, variant.name, variant.price, variant.stock, variant.sourceSku ?? null, position];
    await sql.query(`
      INSERT INTO variants(id, product_id, sku, name, price, stock, source_sku, sort_position)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (id) DO UPDATE SET sku=EXCLUDED.sku, name=EXCLUDED.name, price=EXCLUDED.price,
        stock=EXCLUDED.stock, source_sku=EXCLUDED.source_sku, sort_position=EXCLUDED.sort_position, archived=false`, fields);

    if (!previous || previous.price !== variant.price || previous.stock !== variant.stock) {
      changes.push({ sku: variant.sku, price: variant.price, stock: variant.stock, before: previous && { price: previous.price, stock: previous.stock } });
    }
  }

  const removed = existing.filter((variant) => !variant.archived && !kept.has(variant.id));
  if (removed.length) {
    if (removed.some((variant) => variant.reserved > 0)) throw new StoreError("A removed variant still has units committed to an order", 409);
    await sql.query("UPDATE variants SET archived = true WHERE id = ANY($1::uuid[])", [removed.map((variant) => variant.id)]);
  }

  await sql.query("INSERT INTO audit_log(id, action, subject_id, summary) VALUES ($1, $2, $3, $4)",
    [randomUUID(), id ? "product_updated" : "product_created", productId, JSON.stringify({ status: product.status,
      category: product.category, discountPercent: product.discountPercent, freeDelivery: product.freeDelivery, changes })]);
  return productId;
}

export async function saveProduct(input: unknown, id?: string) {
  if (id && !isUuid(id)) throw new StoreError("Product not found", 404);
  const product = validateProduct(input);
  const database = await db();

  try {
    return await database.transaction(async (sql) => {
      const productId = await writeProduct(sql, product, id);
      const [saved] = await readProducts(sql, "admin", undefined, productId);
      return saved;
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "23505") {
      throw new StoreError("A product already uses this URL slug, SKU, or supplier ID", 409);
    }
    throw error;
  }
}

export async function importProductDrafts(products: ProductInput[], options: { fillMissingImages?: boolean } = {}): Promise<{ created: number; skipped: number; imagesUpdated: number }> {
  if (products.length > 50) throw new StoreError("Import up to 50 products per file");
  const database = await db();
  let created = 0;
  let skipped = 0;
  let imagesUpdated = 0;
  for (const entry of products) {
    const product = validateProduct({ ...entry, status: "draft" });
    try {
      const result = await database.transaction(async (sql) => {
        const existing = await sql.query<{ id: string; source: string | null; source_id: string | null }>(`
          SELECT id, source, source_id FROM products WHERE slug = $1 OR (source = $2 AND source_id = $3) LIMIT 1 FOR UPDATE`,
        [product.slug, product.source ?? null, product.sourceId ?? null]);
        if (existing.rows.length) {
          const previous = existing.rows[0];
          if (options.fillMissingImages && product.source === "markaz" && previous.source === product.source &&
              previous.source_id === product.sourceId && product.images.length) {
            const updated = await sql.query(`UPDATE products SET images = $2, updated_at = now()
              WHERE id = $1 AND jsonb_array_length(images) = 0 RETURNING id`, [previous.id, JSON.stringify(product.images)]);
            if (updated.rows.length) {
              await sql.query("INSERT INTO audit_log(id, action, subject_id, summary) VALUES ($1, $2, $3, $4)",
                [randomUUID(), "markaz_images_linked", previous.id, JSON.stringify({ imageCount: product.images.length })]);
              return "images_updated";
            }
          }
          return "skipped";
        }
        await writeProduct(sql, product);
        return "created";
      });
      if (result === "created") created += 1;
      else if (result === "images_updated") imagesUpdated += 1;
      else skipped += 1;
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && error.code === "23505") skipped += 1;
      else throw error;
    }
  }
  return { created, skipped, imagesUpdated };
}
