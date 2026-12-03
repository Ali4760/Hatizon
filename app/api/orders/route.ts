import { listOrdersForGuest } from "@/lib/cod-orders";
import { readGuestSessionFromRequest } from "@/lib/guest-auth";
import { json, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return storeResponse(async () => {
    const session = readGuestSessionFromRequest(request);
    if (!session) {
      return json({ orders: [], profile: null });
    }
    const orders = await listOrdersForGuest(session.cid);
    return json({
      orders,
      profile: { name: session.name, phone: session.phone },
    });
  });
}
