import { requireAdmin } from "@/lib/admin-auth";
import { listAdminProducts, saveProduct } from "@/lib/store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return storeResponse(async () => {
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    return json({ products: await listAdminProducts() });
  });
}

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    return json({ product: await saveProduct(await readJson(request)) }, 201);
  });
}
