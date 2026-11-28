import { requireAdmin } from "@/lib/admin-auth";
import { getAdminOrder, updateShipment } from "@/lib/order-store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return storeResponse(async () => {
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const { id } = await params;
    return json({ order: await getAdminOrder(id) });
  });
}

export function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const { id } = await params;
    return json({ order: await updateShipment(id, await readJson(request, 5_000)) });
  });
}
