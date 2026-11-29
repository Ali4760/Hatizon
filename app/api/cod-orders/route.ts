import { placeCodOrder } from "@/lib/cod-orders";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    return json({ order: await placeCodOrder(await readJson(request, 32_000)) }, 201);
  });
}
