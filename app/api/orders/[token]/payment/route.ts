import { simulatePayment } from "@/lib/order-store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";

export function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return storeResponse(async () => {
    checkOrigin(request);
    const { token } = await params;
    return json(await simulatePayment(token, await readJson(request, 5_000)));
  });
}
