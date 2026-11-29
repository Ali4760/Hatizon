import { requireAdmin } from "@/lib/admin-auth";
import { deleteProduct, getAdminProduct, saveProduct } from "@/lib/store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return storeResponse(async () => {
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const { id } = await params;
    return json({ product: await getAdminProduct(id) });
  });
}

export function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const { id } = await params;
    return json({ product: await saveProduct(await readJson(request), id) });
  });
}

export function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return storeResponse(async () => {
    checkOrigin(request);
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    const { id } = await params;
    return json({ deleted: await deleteProduct(id) });
  });
}
