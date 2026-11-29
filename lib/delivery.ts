export interface DeliveryZone {
  price: number;
  estimate: string;
}

const previewZones: Record<string, DeliveryZone> = {
  Karachi: { price: 18000, estimate: "1–2 business days" },
  Lahore: { price: 25000, estimate: "2–4 business days" },
  Islamabad: { price: 25000, estimate: "2–4 business days" },
  Rawalpindi: { price: 25000, estimate: "2–4 business days" },
  Faisalabad: { price: 27000, estimate: "3–5 business days" },
  Multan: { price: 27000, estimate: "3–5 business days" },
};

export function isLocalPreview() {
  return process.env.HAZITON_CATALOG === "memory"
    || process.env.HAZITON_LOCAL_PREVIEW === "1"
    || (process.env.NODE_ENV !== "production" && !process.env.FIRESTORE_EMULATOR_HOST
      && !process.env.GOOGLE_APPLICATION_CREDENTIALS && process.env.HAZITON_CATALOG !== "firestore");
}

function isDeliveryZone(zone: unknown): zone is DeliveryZone {
  if (!zone || typeof zone !== "object") return false;
  const { price, estimate } = zone as Partial<DeliveryZone>;
  return typeof price === "number" && Number.isSafeInteger(price) && price >= 0 && price <= 1_000_000
    && typeof estimate === "string" && Boolean(estimate.trim());
}

export function getDeliveryZones(): Record<string, DeliveryZone> {
  if (!process.env.HAZITON_DELIVERY_ZONES) {
    return isLocalPreview() ? previewZones : {};
  }

  const zones: unknown = JSON.parse(process.env.HAZITON_DELIVERY_ZONES);
  if (!zones || typeof zones !== "object" || Array.isArray(zones)) {
    throw new Error("HAZITON_DELIVERY_ZONES must be a JSON object");
  }

  for (const [city, zone] of Object.entries(zones)) {
    if (!city.trim() || city !== city.trim() || !isDeliveryZone(zone)) {
      throw new Error("A configured delivery zone is invalid");
    }
  }

  return zones as Record<string, DeliveryZone>;
}

export function getOtherCityDelivery(): DeliveryZone | undefined {
  const setting = process.env.HAZITON_OTHER_CITY_DELIVERY;
  if (!setting) {
    return isLocalPreview() && !process.env.HAZITON_DELIVERY_ZONES
      ? { price: 27000, estimate: "3–5 business days" }
      : undefined;
  }

  const zone: unknown = JSON.parse(setting);
  if (!isDeliveryZone(zone)) throw new Error("HAZITON_OTHER_CITY_DELIVERY must be a valid delivery zone");
  return zone;
}

export function findCityDelivery(city: string, zones: Record<string, DeliveryZone>, otherCity?: DeliveryZone) {
  const name = city.trim().replace(/\s+/g, " ");
  if (!name) return undefined;

  const normalizedName = name.toLowerCase();
  const match = Object.entries(zones).find(([entry]) => entry.replace(/\s+/g, " ").toLowerCase() === normalizedName);
  if (match) return { ...match[1], city: match[0] };
  return otherCity ? { ...otherCity, city: name } : undefined;
}
