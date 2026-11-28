import { getPublicOrder } from "@/lib/order-store";
import { json, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  return storeResponse(async () => {
    const { token } = await params;
    return json({ order: await getPublicOrder(token) });
  });
}
