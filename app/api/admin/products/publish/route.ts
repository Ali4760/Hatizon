import { requireAdmin } from "@/lib/admin-auth";
import { publishProducts } from "@/lib/store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Publishes several finished drafts together, so the store updates once.
export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const body = await readJson(request, 8_000) as { ids?: unknown } | null;
    return json(await publishProducts(body?.ids));
  });
}
