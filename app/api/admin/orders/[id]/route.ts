import { requireAdmin } from "@/lib/admin-auth";
import { deleteCodOrder, updateCodOrderStatus } from "@/lib/cod-orders";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const { id } = await params;
    return json({ order: await updateCodOrderStatus(id, await readJson(request, 4_000)) });
  });
}

export function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const { id } = await params;
    return json({ deleted: await deleteCodOrder(id) });
  });
}
