import type { PromotionSettings } from "./commerce";
import { invalidateCatalogCache } from "./catalog-cache";
import { catalogBackend } from "./catalog-db";
import { validatePromotions } from "./catalog-policy";
import { StoreError } from "./store-errors";

const empty: PromotionSettings = { siteDiscountPercent: 0, categoryDiscounts: {} };

export async function getPromotionSettings(): Promise<PromotionSettings> {
  const value = await (await catalogBackend()).getSetting("promotions");
  return value ? validatePromotions(value) : empty;
}

export async function savePromotionSettings(input: unknown) {
  let settings: PromotionSettings;
  try { settings = validatePromotions(input); }
  catch (error) { throw new StoreError(error instanceof Error ? error.message : "Enter valid discount settings."); }
  await (await catalogBackend()).putSetting("promotions", settings);
  await invalidateCatalogCache();
  return settings;
}
