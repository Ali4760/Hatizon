import { placeOrder } from "@/lib/order-store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    const { reused, ...result } = await placeOrder(await readJson(request, 20_000));
    return json(result, reused ? 200 : 201);
  });
}
