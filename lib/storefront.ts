import { gymCategories, techCategories, gymCategoryName, techCategoryName } from "./catalog-policy";
export { gymCategories, techCategories, gymCategoryName, techCategoryName, matchesShopCategory } from "./catalog-policy";

// Put both collections in the first rows of the category grid.
export const storeCategories = [
  gymCategories[0], techCategories[0], gymCategories[1], techCategories[1],
  gymCategories[2], techCategories[2], gymCategories[3], techCategories[3],
  ...gymCategories.slice(4),
];

export const shopCategories = [gymCategoryName, techCategoryName, ...storeCategories.map(({ name }) => name)];

export function shopLink(category?: string) {
  return category ? `/shop?category=${encodeURIComponent(category)}` : "/shop";
}
