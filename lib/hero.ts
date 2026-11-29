import { randomUUID } from "node:crypto";
import { invalidateCatalogCache, runCached } from "./catalog-cache";
import { catalogBackend } from "./catalog-db";
import type { HeroBanner, HeroSettings } from "./commerce";
import { catalogImageUrl } from "./product-images";
import { asRecord, isUuid, StoreError, textField } from "./store-errors";

const defaultHero: HeroSettings = { mode: "auto", productIds: [], banners: [] };

function validLinkUrl(value: unknown) {
  const link = textField(value, "Banner link", 500, false);
  if (!link) return undefined;
  if (link.startsWith("/") && !link.startsWith("//") && !/[\\\u0000-\u001f]/.test(link)) return link;
  const parsed = URL.parse(link);
  if (parsed && parsed.protocol === "https:" && !parsed.username && !parsed.password) return parsed.href;
  throw new StoreError("Banner link must start with / or https://");
}

export function validateHeroSettings(input: unknown): HeroSettings {
  const value = asRecord(input, "Hero settings are required");
  const mode = value.mode === "custom" ? "custom" : "auto";
  const rawIds = value.productIds ?? [];
  if (!Array.isArray(rawIds) || rawIds.length > 12 || !rawIds.every((id) => typeof id === "string" && isUuid(id))) {
    throw new StoreError("Select up to 12 valid products for the hero slider");
  }
  const productIds = [...new Set(rawIds as string[])];

  const rawBanners = value.banners ?? [];
  if (!Array.isArray(rawBanners) || rawBanners.length > 10) {
    throw new StoreError("Add up to 10 custom banners");
  }
  const banners: HeroBanner[] = rawBanners.map((entry, index) => {
    const row = asRecord(entry, `Banner ${index + 1} is invalid`);
    const image = catalogImageUrl(textField(row.image, `Banner ${index + 1} image`, 2048));
    if (!image) throw new StoreError("Use an uploaded Hatizon photo or approved Markaz image for each banner");
    const title = textField(row.title, `Banner ${index + 1} title`, 120, false);
    const subtitle = textField(row.subtitle, `Banner ${index + 1} subtitle`, 200, false) || undefined;
    const linkUrl = validLinkUrl(row.linkUrl);
    const id = textField(row.id, "Banner ID", 60, false) || randomUUID();
    return { id, image, title, subtitle, linkUrl };
  });

  return { mode, productIds, banners };
}

export async function getHeroSettings(): Promise<HeroSettings> {
  const value = await (await catalogBackend()).getSetting("hero");
  if (!value) return defaultHero;
  try {
    return validateHeroSettings(value);
  } catch {
    return defaultHero;
  }
}

export async function getCachedHeroSettings(): Promise<HeroSettings> {
  return runCached("catalog-hero", getHeroSettings);
}

export async function saveHeroSettings(input: unknown): Promise<HeroSettings> {
  const settings = validateHeroSettings(input);
  await (await catalogBackend()).putSetting("hero", settings);
  await invalidateCatalogCache();
  return settings;
}
