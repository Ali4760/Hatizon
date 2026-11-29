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

export function formatPkr(minorUnits: number) {
  const rupees = new Intl.NumberFormat("en-PK", {
    minimumFractionDigits: Number.isInteger(minorUnits / 100) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minorUnits / 100);
  return `Rs. ${rupees}`;
}
