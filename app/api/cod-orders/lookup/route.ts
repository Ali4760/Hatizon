import { getPublicOrderByToken, lookupPublicOrder } from "@/lib/cod-orders";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return storeResponse(async () => {
    const token = new URL(request.url).searchParams.get("token") || "";
    const order = await getPublicOrderByToken(token);
    if (!order) return json({ error: "Order not found" }, 404);
    return json({ order });
  });
}

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    return json({ order: await lookupPublicOrder(await readJson(request, 4_000)) });
  });
}
