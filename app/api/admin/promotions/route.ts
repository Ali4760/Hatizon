import { requireAdmin } from "@/lib/admin-auth";
import { getPromotionSettings, savePromotionSettings } from "@/lib/promotions";
import { json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return storeResponse(async () => {
    if (!await requireAdmin(request)) return json({ error: "Manager access is required." }, 401);
    return json({ settings: await getPromotionSettings() });
  });
}

export function PUT(request: Request) {
  return storeResponse(async () => {
    if (!await requireAdmin(request)) return json({ error: "Manager access is required." }, 401);
    return json({ settings: await savePromotionSettings(await readJson(request, 24_000)) });
  });
}
