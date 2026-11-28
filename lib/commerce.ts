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

export type PaymentMethod = "card" | "easypaisa" | "jazzcash";
export type PaymentStatus = "pending" | "paid" | "failed" | "expired";
export type OrderStatus = "pending" | "confirmed" | "cancelled";
export type ShipmentStatus = "unfulfilled" | "packing" | "shipped" | "delivered" | "returned";

export interface OrderCustomer {
  name: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  postalCode?: string;
}

export interface PublicOrder {
  reference: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shipmentStatus: ShipmentStatus;
  paymentMethod: PaymentMethod;
  quote: CartQuote;
  createdAt: string;
  trackingNumber?: string;
  courier?: string;
  demo: boolean;
}

export interface AdminOrder extends PublicOrder {
  id: string;
  customer: OrderCustomer;
  providerReference?: string;
  paymentAttempts: number;
  settlementStatus: "not_applicable" | "unreconciled";
}

export function formatPkr(minorUnits: number) {
  const rupees = new Intl.NumberFormat("en-PK", {
    minimumFractionDigits: Number.isInteger(minorUnits / 100) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minorUnits / 100);
  return `Rs. ${rupees}`;
}
