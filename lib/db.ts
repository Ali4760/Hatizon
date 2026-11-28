import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { isLocalPreview } from "./delivery";
import { departmentSeedProducts, seedProducts } from "./seed-products";
import { fitnessSeedProducts } from "./fitness-products";
import type { ProductInput } from "./commerce";

interface Result<Row> {
  rows: Row[];
}

export interface Sql {
  query<Row = Record<string, unknown>>(text: string, values?: unknown[]): Promise<Result<Row>>;
  exec(text: string): Promise<void>;
}

interface Database extends Sql {
  transaction<T>(run: (sql: Sql) => Promise<T>): Promise<T>;
}

export const databaseSchema = `
  CREATE TABLE IF NOT EXISTS settings (
    name text PRIMARY KEY,
    value text NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id uuid PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    category text NOT NULL,
    description text NOT NULL,
    images jsonb NOT NULL,
    specs jsonb NOT NULL,
    warranty text NOT NULL,
    status text NOT NULL CHECK (status IN ('draft','published','archived')),
    source text,
    source_id text,
    source_url text,
    sort_position int NOT NULL DEFAULT 10000,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (source, source_id)
  );

  CREATE TABLE IF NOT EXISTS variants (
    id uuid PRIMARY KEY,
    product_id uuid NOT NULL REFERENCES products(id),
    sku text NOT NULL UNIQUE,
    name text NOT NULL,
    price int NOT NULL CHECK (price > 0),
    stock int NOT NULL CHECK (stock >= 0),
    reserved int NOT NULL DEFAULT 0 CHECK (reserved >= 0 AND reserved <= stock),
    source_sku text,
    archived boolean NOT NULL DEFAULT false,
    sort_position int NOT NULL DEFAULT 0,
    UNIQUE (product_id, source_sku)
  );
  CREATE INDEX IF NOT EXISTS variants_product_index ON variants(product_id);
  CREATE INDEX IF NOT EXISTS products_status_position_index ON products(status, sort_position);

  ALTER TABLE products ADD COLUMN IF NOT EXISTS search_keywords jsonb NOT NULL DEFAULT '[]'::jsonb;
  ALTER TABLE products ADD COLUMN IF NOT EXISTS discount_percent int NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 99);
  ALTER TABLE products ADD COLUMN IF NOT EXISTS free_delivery boolean NOT NULL DEFAULT false;

  INSERT INTO settings(name, value) VALUES ('promotion_settings', '{"siteDiscountPercent":0,"categoryDiscounts":{}}') ON CONFLICT DO NOTHING;

  CREATE TABLE IF NOT EXISTS orders (
    id uuid PRIMARY KEY,
    reference text NOT NULL UNIQUE,
    tracking_hash text NOT NULL UNIQUE,
    idempotency_hash text NOT NULL UNIQUE,
    request_hash text NOT NULL,
    customer jsonb NOT NULL,
    quote jsonb NOT NULL,
    status text NOT NULL CHECK (status IN ('pending','confirmed','cancelled')),
    payment_status text NOT NULL CHECK (payment_status IN ('pending','paid','failed','expired')),
    shipment_status text NOT NULL DEFAULT 'unfulfilled' CHECK (shipment_status IN ('unfulfilled','packing','shipped','delivered','returned')),
    payment_method text NOT NULL CHECK (payment_method IN ('card','easypaisa','jazzcash')),
    demo boolean NOT NULL,
    courier text,
    tracking_number text,
    hold_expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS orders_active_holds_index ON orders(hold_expires_at) WHERE payment_status = 'pending';

  CREATE TABLE IF NOT EXISTS checkout_keys (
    idempotency_hash text PRIMARY KEY
  );

  CREATE TABLE IF NOT EXISTS order_inventory (
    order_id uuid NOT NULL REFERENCES orders(id),
    variant_id uuid NOT NULL REFERENCES variants(id),
    quantity int NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_id, variant_id)
  );

  CREATE TABLE IF NOT EXISTS payment_attempts (
    id uuid PRIMARY KEY,
    order_id uuid NOT NULL REFERENCES orders(id),
    provider text NOT NULL,
    status text NOT NULL CHECK (status IN ('pending','paid','failed','expired')),
    amount bigint NOT NULL CHECK (amount > 0),
    currency text NOT NULL CHECK (currency = 'PKR'),
    provider_reference text UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX IF NOT EXISTS payment_attempts_active_index ON payment_attempts(order_id) WHERE status = 'pending';
  CREATE INDEX IF NOT EXISTS payment_attempts_order_index ON payment_attempts(order_id, created_at);

  CREATE TABLE IF NOT EXISTS payment_events (
    provider text NOT NULL,
    reference text NOT NULL,
    attempt_id uuid NOT NULL REFERENCES payment_attempts(id),
    status text NOT NULL CHECK (status IN ('paid','failed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (provider, reference)
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id uuid PRIMARY KEY,
    action text NOT NULL,
    subject_id uuid NOT NULL,
    summary jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  );
`;

async function localDatabase() {
  const dataDir = resolve(/* turbopackIgnore: true */ process.env.HAZITON_DATA_DIR || ".haziton/store");
  await mkdir(dirname(dataDir), { recursive: true });
  const local = await PGlite.create(dataDir);

  const connection: Database = {
    query: (text, values) => local.query(text, values),
    exec: async (text) => { await local.exec(text); },
    transaction: (run) => local.transaction((tx) => run({
      query: (text, values) => tx.query(text, values),
      exec: async (text) => { await tx.exec(text); },
    })),
  };
  return connection;
}

function managedDatabase(connectionString: string): Database {
  const pool = new Pool({ connectionString });
  return {
    query: async <Row>(text: string, values?: unknown[]) => {
      const result = await pool.query(text, values);
      return { rows: result.rows as Row[] };
    },
    exec: async (text) => { await pool.query(text); },
    transaction: async (run) => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const value = await run({
          query: async <Row>(text: string, values?: unknown[]) => {
            const result = await client.query(text, values);
            return { rows: result.rows as Row[] };
          },
          exec: async (text) => { await client.query(text); },
        });
        await client.query("COMMIT");
        return value;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

async function seedLocalCatalog(sql: Sql, key: string, products: ProductInput[], offset: number) {
  const result = await sql.query("INSERT INTO settings(name, value) VALUES ($1, 'done') ON CONFLICT DO NOTHING RETURNING name", [key]);
  if (!result.rows.length) return;

  for (const [position, product] of products.entries()) {
    const existing = await sql.query("SELECT 1 FROM variants WHERE sku = ANY($1::text[]) LIMIT 1", [product.variants.map(({ sku }) => sku)]);
    if (existing.rows.length) continue;

    const id = randomUUID();
    const inserted = await sql.query(`
      INSERT INTO products(id, slug, name, category, description, images, specs, warranty, status, sort_position)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [id, product.slug, product.name, product.category, product.description, JSON.stringify(product.images),
      JSON.stringify(product.specs), product.warranty, product.status, offset + position]);
    if (!inserted.rows.length) continue;

    for (const [index, variant] of product.variants.entries()) {
      await sql.query(`
        INSERT INTO variants(id, product_id, sku, name, price, stock, sort_position)
        VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [randomUUID(), id, variant.sku, variant.name, variant.price, variant.stock, index]);
    }
  }
}

async function focusPreviewCatalog(sql: Sql) {
  const result = await sql.query("INSERT INTO settings(name, value) VALUES ('preview_fitness_focus_v1', 'done') ON CONFLICT DO NOTHING RETURNING name");
  if (!result.rows.length) return;

  // Retain previous demo records for order history and preserve products edited by the owner.
  for (const product of [...seedProducts, ...departmentSeedProducts]) {
    await sql.query(`UPDATE products SET status = 'archived', updated_at = now()
      WHERE slug = $1 AND name = $2 AND source IS NULL AND updated_at = created_at`, [product.slug, product.name]);
  }
  await seedLocalCatalog(sql, "preview_fitness_products_v1", fitnessSeedProducts, 0);
}

async function restorePreviewTech(sql: Sql) {
  const result = await sql.query("INSERT INTO settings(name, value) VALUES ('preview_gym_and_tech_v1', 'done') ON CONFLICT DO NOTHING RETURNING name");
  if (!result.rows.length) return;

  for (const product of seedProducts) {
    await sql.query(`UPDATE products SET status = 'published', updated_at = now()
      WHERE slug = $1 AND name = $2 AND source IS NULL AND status = 'archived'
      AND description = $3 AND images = $4::jsonb AND specs = $5::jsonb AND warranty = $6`,
    [product.slug, product.name, product.description, JSON.stringify(product.images), JSON.stringify(product.specs), product.warranty]);
  }
  await seedLocalCatalog(sql, "preview_tech_products_v2", seedProducts, fitnessSeedProducts.length);
}

async function connect() {
  const url = process.env.DATABASE_URL;
  if (!url && !isLocalPreview()) throw new Error("DATABASE_URL is required outside local preview");

  const database = url ? managedDatabase(url) : await localDatabase();
  await database.transaction(async (sql) => {
    if (url) await sql.query("SELECT pg_advisory_xact_lock(913551753)");
    await sql.exec(databaseSchema);
    await sql.query(
      "INSERT INTO settings(name, value) VALUES ('tracking_secret', $1) ON CONFLICT DO NOTHING",
      [randomBytes(32).toString("hex")],
    );
    if (!url) {
      await focusPreviewCatalog(sql);
      await restorePreviewTech(sql);
    }
  });
  return database;
}

const globalDatabase = globalThis as typeof globalThis & { hazitonDatabase?: Promise<Database> };

export function db() {
  globalDatabase.hazitonDatabase ??= connect().catch((error) => {
    delete globalDatabase.hazitonDatabase;
    throw error;
  });
  return globalDatabase.hazitonDatabase;
}
