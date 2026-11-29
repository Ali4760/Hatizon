import { requireAdmin } from "@/lib/admin-auth";
import { getHeroSettings, saveHeroSettings } from "@/lib/hero";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return storeResponse(async () => {
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    return json({ settings: await getHeroSettings() });
  });
}

export function PUT(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    return json({ settings: await saveHeroSettings(await readJson(request, 48_000)) });
  });
}
