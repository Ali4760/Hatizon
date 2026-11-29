import { requireAdmin } from "@/lib/admin-auth";
import { batchUpdateProducts } from "@/lib/store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const body = await readJson(request, 12_000) as { action?: unknown; ids?: unknown } | null;
    return json(await batchUpdateProducts(body?.action, body?.ids));
  });
}
