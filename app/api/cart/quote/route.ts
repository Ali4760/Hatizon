import { getDeliveryZones } from "@/lib/delivery";
import { getCheckoutModes, quoteCart } from "@/lib/order-store";
import { checkOrigin, json, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return storeResponse(async () => json({ modes: getCheckoutModes(), cities: Object.keys(getDeliveryZones()) }));
}

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    return json({ quote: await quoteCart(await readJson(request, 20_000)) });
  });
}
