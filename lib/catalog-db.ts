import { fitnessSeedProducts } from "./fitness-products";
import { seedProducts } from "./seed-products";
import type { CodOrder, ProductInput, ProductStatus } from "./commerce";

export interface StoredVariant {
  id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
  sourceSku?: string;
}

export interface StoredProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  images: string[];
  specs: Record<string, string>;
  warranty: string;
  status: ProductStatus;
  source?: string;
  sourceId?: string;
  sourceUrl?: string;
  searchKeywords: string[];
  discountPercent: number;
  freeDelivery: boolean;
  sortPosition: number;
  createdAt: string;
  updatedAt: string;
  variants: StoredVariant[];
}

// The catalog is small, so each backend only needs to list, save, remove, and store settings and COD orders.
export interface CatalogBackend {
  list(): Promise<StoredProduct[]>;
  put(product: StoredProduct): Promise<void>;
  remove(id: string): Promise<void>;
  getSetting(name: string): Promise<unknown | null>;
  putSetting(name: string, value: unknown): Promise<void>;
  listOrders(): Promise<CodOrder[]>;
  listOrdersByCustomerId(customerId: string): Promise<CodOrder[]>;
  getOrder(id: string): Promise<CodOrder | null>;
  getOrderByToken(token: string): Promise<CodOrder | null>;
  findOrderByReference(reference: string): Promise<CodOrder | null>;
  putOrder(order: CodOrder): Promise<void>;
  removeOrder(id: string): Promise<void>;
}

function withoutUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function firestoreBackend(): Promise<CatalogBackend> {
  const { getApps, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  if (!getApps().length) {
    initializeApp(process.env.FIREBASE_CONFIG || process.env.GOOGLE_CLOUD_PROJECT
      ? undefined
      : { projectId: process.env.GCLOUD_PROJECT || "hatizon-38a30" });
  }
  const firestore = getFirestore();
  const products = firestore.collection("products");
  const settings = firestore.collection("settings");
  const orders = firestore.collection("orders");
  return {
    async list() {
      const snapshot = await products.get();
      return snapshot.docs.map((doc) => doc.data() as StoredProduct)
        .sort((left, right) => left.sortPosition - right.sortPosition || left.createdAt.localeCompare(right.createdAt));
    },
    async put(product) {
      await products.doc(product.id).set(withoutUndefined(product));
    },
    async remove(id) {
      await products.doc(id).delete();
    },
    async getSetting(name) {
      const doc = await settings.doc(name).get();
      return doc.exists ? (doc.data() as { value: unknown }).value : null;
    },
    async putSetting(name, value) {
      await settings.doc(name).set({ value: withoutUndefined(value) });
    },
    async listOrders() {
      const snapshot = await orders.get();
      return snapshot.docs.map((doc) => doc.data() as CodOrder)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },
    async listOrdersByCustomerId(customerId) {
      const snapshot = await orders.where("customerId", "==", customerId).get();
      return snapshot.docs.map((doc) => doc.data() as CodOrder)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },
    async getOrder(id) {
      const doc = await orders.doc(id).get();
      return doc.exists ? (doc.data() as CodOrder) : null;
    },
    async getOrderByToken(token) {
      const snapshot = await orders.where("trackingToken", "==", token).limit(1).get();
      return snapshot.empty ? null : (snapshot.docs[0].data() as CodOrder);
    },
    async findOrderByReference(reference) {
      const snapshot = await orders.where("reference", "==", reference).limit(1).get();
      return snapshot.empty ? null : (snapshot.docs[0].data() as CodOrder);
    },
    async putOrder(order) {
      await orders.doc(order.id).set(withoutUndefined(order));
    },
    async removeOrder(id) {
      await orders.doc(id).delete();
    },
  };
}

function sampleProduct(input: ProductInput, sortPosition: number): StoredProduct {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), slug: input.slug, name: input.name, category: input.category, description: input.description,
    images: input.images, specs: input.specs, warranty: input.warranty, status: input.status,
    searchKeywords: input.searchKeywords ?? [], discountPercent: input.discountPercent ?? 0,
    freeDelivery: input.freeDelivery ?? false, sortPosition, createdAt: now, updatedAt: now,
    variants: input.variants.map((variant) => ({
      id: crypto.randomUUID(), sku: variant.sku, name: variant.name, price: variant.price, stock: variant.stock,
    })),
  };
}

// Used for local development and tests (HAZITON_CATALOG=memory). Nothing is saved between restarts.
function memoryBackend(): CatalogBackend {
  const rows = new Map<string, StoredProduct>();
  const values = new Map<string, unknown>();
  const orders = new Map<string, CodOrder>();
  [...fitnessSeedProducts, ...seedProducts].forEach((input, index) => {
    const product = sampleProduct(input, index);
    rows.set(product.id, product);
  });
  return {
    async list() {
      return [...rows.values()].map((row) => structuredClone(row))
        .sort((left, right) => left.sortPosition - right.sortPosition || left.createdAt.localeCompare(right.createdAt));
    },
    async put(product) { rows.set(product.id, structuredClone(product)); },
    async remove(id) { rows.delete(id); },
    async getSetting(name) { return values.has(name) ? structuredClone(values.get(name)) : null; },
    async putSetting(name, value) { values.set(name, structuredClone(value)); },
    async listOrders() {
      return [...orders.values()].map((order) => structuredClone(order))
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },
    async listOrdersByCustomerId(customerId) {
      return [...orders.values()]
        .filter((order) => order.customerId === customerId)
        .map((order) => structuredClone(order))
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    },
    async getOrder(id) { return orders.has(id) ? structuredClone(orders.get(id)!) : null; },
    async getOrderByToken(token) {
      for (const order of orders.values()) if (order.trackingToken === token) return structuredClone(order);
      return null;
    },
    async findOrderByReference(reference) {
      for (const order of orders.values()) if (order.reference === reference) return structuredClone(order);
      return null;
    },
    async putOrder(order) { orders.set(order.id, structuredClone(order)); },
    async removeOrder(id) { orders.delete(id); },
  };
}

const shared = globalThis as typeof globalThis & { hazitonCatalog?: Promise<CatalogBackend> };

function useMemoryBackend() {
  if (process.env.HAZITON_CATALOG === "memory") return true;
  return process.env.NODE_ENV !== "production"
    && !process.env.FIRESTORE_EMULATOR_HOST
    && !process.env.GOOGLE_APPLICATION_CREDENTIALS
    && process.env.HAZITON_CATALOG !== "firestore";
}

export function catalogBackend() {
  shared.hazitonCatalog ??= (useMemoryBackend() ? Promise.resolve(memoryBackend()) : firestoreBackend())
    .catch((error) => {
      delete shared.hazitonCatalog;
      throw error;
    });
  return shared.hazitonCatalog;
}
