import type { Product, PromotionSettings } from "./commerce";

export const gymCategories = [
  { name: "Protein", description: "Protein powders", image: "/products/protein.webp" },
  { name: "Pre-workout", description: "Pre-workout supplements", image: "/products/pre-workout.webp" },
  { name: "Lifting Belts", description: "Belts for your training kit", image: "/products/lifting-belt.webp" },
  { name: "Training Gloves", description: "Fingerless gym gloves", image: "/products/gloves.webp" },
  { name: "Lifting Straps", description: "Hand straps & grip accessories", image: "/products/straps.webp" },
  { name: "Wrist Wraps", description: "Wraps for lifting sessions", image: "/products/wrist-wraps.webp" },
  { name: "Shakers", description: "Mix, carry & go", image: "/products/shaker.webp" },
  { name: "Knee Sleeves", description: "Sleeves for your gym bag", image: "/products/knee-sleeves.webp" },
] as const;
export const techCategories = [
  { name: "Audio", description: "Earbuds & headphones", image: "/products/earbuds.webp" },
  { name: "Cables & Charging", description: "Cables, chargers & power banks", image: "/products/cable.webp" },
  { name: "Smartwatches", description: "Everyday wearable tech", image: "/products/watch.webp" },
  { name: "Accessories", description: "Gear for your setup", image: "/products/stand.webp" },
] as const;
export const gymCategoryName = "Gym & Supplements";
export const techCategoryName = "Tech & Accessories";
const key = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export function matchesShopCategory(category: string, filter: string) {
  const value = key(category);
  return value === key(filter)
    || (key(filter) === key(gymCategoryName) && gymCategories.some(({ name }) => key(name) === value))
    || (key(filter) === key(techCategoryName) && techCategories.some(({ name }) => key(name) === value));
}

export function categoryLabel(value: string) {
  const text = value.trim().replace(/\s+/g, " ");
  return [gymCategoryName, techCategoryName, ...gymCategories.map(({ name }) => name), ...techCategories.map(({ name }) => name)]
    .find((name) => key(name) === key(text)) || text;
}

export function discountPercent(product: { category: string; discountPercent?: number }, settings: PromotionSettings) {
  return Math.max(product.discountPercent || 0, settings.siteDiscountPercent,
    ...Object.entries(settings.categoryDiscounts).filter(([category]) => matchesShopCategory(product.category, category)).map(([, percent]) => percent));
}

export function discountedPrice(price: number, percent: number) {
  return Math.max(1, Math.round(price * (100 - percent) / 100));
}

export function validatePromotions(input: unknown): PromotionSettings {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Enter valid discount settings.");
  const value = input as Record<string, unknown>;
  const valid = (percent: unknown): percent is number => typeof percent === "number" && Number.isInteger(percent) && percent >= 0 && percent <= 99;
  if (!valid(value.siteDiscountPercent)) throw new Error("Site-wide discount must be a whole percentage from 0 to 99.");
  if (!value.categoryDiscounts || typeof value.categoryDiscounts !== "object" || Array.isArray(value.categoryDiscounts)) throw new Error("Enter valid category discounts.");
  const rules = Object.entries(value.categoryDiscounts);
  if (rules.length > 100) throw new Error("Use up to 100 category discounts.");
  const seen = new Set<string>();
  const categories = rules.map(([category, percent]) => {
    const name = categoryLabel(category);
    if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name) || seen.has(key(name)) || !valid(percent)) {
      throw new Error("Choose each category once and use a whole percentage from 0 to 99.");
    }
    seen.add(key(name));
    return [name, percent] as const;
  });
  return { siteDiscountPercent: value.siteDiscountPercent, categoryDiscounts: Object.fromEntries(categories) };
}

export function normalizeSearch(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/pre[\s-]*workout/g, "preworkout").replace(/smart[\s-]*watch/g, "smartwatch")
    .replace(/ear[\s-]+buds?/g, "earbuds").replace(/hand[\s-]*straps?/g, "lifting straps")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
const synonyms = [
  ["earbud", "earbuds", "earphone", "earphones", "handsfree"], ["headphone", "headphones", "headset", "headsets"],
  ["charger", "chargers", "charging"], ["cable", "cables"], ["smartwatch", "smartwatches", "wearable", "wearables"],
  ["watch", "watches"], ["belt", "belts"], ["glove", "gloves"], ["strap", "straps"], ["whey", "protein"],
];

export function searchScore(product: Pick<Product, "name" | "category" | "description" | "specs" | "variants" | "searchKeywords">, query: string) {
  const terms = normalizeSearch(query).split(" ").filter(Boolean).slice(0, 25);
  if (!terms.length) return 1;
  const fields = [
    [product.name, 8], [(product.searchKeywords || []).join(" "), 7], [product.category, 5],
    [product.variants.map(({ name, sku }) => `${name} ${sku}`).join(" "), 3],
    [Object.entries(product.specs).flat().join(" "), 3], [product.description, 1],
  ].map(([text, weight]) => ({ words: normalizeSearch(String(text)).split(" "), weight: Number(weight) }));
  let score = 0;
  for (const term of terms) {
    const alternatives = synonyms.find((group) => group.includes(term)) || [term];
    const match = fields.reduce((best, field) => field.words.some((word) => alternatives.some((alternative) => word === alternative || word.startsWith(alternative))) ? Math.max(best, field.weight) : best, 0);
    if (!match) return 0;
    score += match;
  }
  return score;
}
