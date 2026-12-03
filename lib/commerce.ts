export type ProductStatus = "draft" | "published" | "archived";

export interface Variant {
  id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
  sourceSku?: string;
  originalPrice?: number;
  discountPercent?: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  images: string[];
  specs: Record<string, string>;
  warranty: string;
  status: ProductStatus;
  variants: Variant[];
  source?: string;
  sourceId?: string;
  sourceUrl?: string;
  searchKeywords?: string[];
  discountPercent?: number;
  freeDelivery?: boolean;
}

export interface PromotionSettings {
  siteDiscountPercent: number;
  categoryDiscounts: Record<string, number>;
}

export interface HeroBanner {
  id: string;
  image: string;
  title: string;
  subtitle?: string;
  linkUrl?: string;
}

export interface HeroSettings {
  mode: "auto" | "custom";
  productIds: string[];
  banners: HeroBanner[];
}

export type CodOrderStatus =
  | "in_process"
  | "packed"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export const ORDER_STATUS_LIST: CodOrderStatus[] = [
  "in_process",
  "packed",
  "in_transit",
  "out_for_delivery",
  "delivered",
  "cancelled",
];

export const ORDER_MILESTONES: Array<{ key: CodOrderStatus; label: string }> = [
  { key: "in_process", label: "In Process" },
  { key: "packed", label: "Packed" },
  { key: "in_transit", label: "In Transit" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

export const ORDER_STATUS_LABELS: Record<CodOrderStatus, string> = {
  in_process: "In Process",
  packed: "Packed",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const LEGACY_STATUS_MAP: Record<string, CodOrderStatus> = {
  pending: "in_process",
  confirmed: "packed",
  shipped: "in_transit",
};

/** Normalizes legacy and current order status values into CodOrderStatus. */
export function normalizeOrderStatus(raw: string | undefined | null): CodOrderStatus {
  const key = (raw || "").trim().toLowerCase();
  if (key in LEGACY_STATUS_MAP) return LEGACY_STATUS_MAP[key];
  if ((ORDER_STATUS_LIST as string[]).includes(key)) return key as CodOrderStatus;
  return "in_process";
}

export interface CodCustomer {
  name: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
}

export interface CodOrder {
  id: string;
  reference: string;
  trackingToken?: string;
  customerId?: string;
  customer: CodCustomer;
  quote: CartQuote;
  status: CodOrderStatus;
  courier?: string;
  trackingNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicTrackOrder {
  reference: string;
  trackingToken: string;
  status: CodOrderStatus;
  customerName: string;
  city: string;
  courier?: string;
  trackingNumber?: string;
  quote: CartQuote;
  createdAt: string;
  updatedAt: string;
}

export type ProductInput = Omit<Product, "id" | "variants"> & {
  variants: Array<Omit<Variant, "id"> & { id?: string }>;
};

export interface BasketItem {
  sku: string;
  quantity: number;
}

export interface QuoteLine extends BasketItem {
  productName: string;
  variantName: string;
  image: string | null;
  unitPrice: number;
  lineTotal: number;
  originalUnitPrice?: number;
  discountPercent?: number;
  freeDelivery?: boolean;
}

export interface CartQuote {
  items: QuoteLine[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  currency: "PKR";
  fingerprint: string;
  city: string | null;
  deliveryEstimate?: string;
  discount?: number;
}

export function isValidPakistaniPhone(raw: string): boolean {
  const digits = raw.trim().replace(/[()\s-]/g, "");
  const local = digits.replace(/^\+92/, "0");
  return /^03\d{9}$/.test(local);
}

export function formatPkr(minorUnits: number) {
  const rupees = new Intl.NumberFormat("en-PK", {
    minimumFractionDigits: Number.isInteger(minorUnits / 100) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minorUnits / 100);
  return `Rs. ${rupees}`;
}
