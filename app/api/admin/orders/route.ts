import { requireAdmin } from "@/lib/admin-auth";
import { listAdminOrders } from "@/lib/order-store";
import { json, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return storeResponse(async () => {
    if (!(await requireAdmin(request))) return json({ error: "Sign in to open the manager panel" }, 401);
    return json({ orders: await listAdminOrders() });
  });
}
