import { quoteCart } from "@/lib/quote";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    return json({ quote: await quoteCart(await readJson(request, 20_000)) });
  });
}
