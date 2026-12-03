import { placeCodOrder } from "@/lib/cod-orders";
import { buildGuestSetCookieHeader, createGuestToken, readGuestSessionFromRequest } from "@/lib/guest-auth";
import { checkOrigin, readJson, storeResponse } from "@/lib/store-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request) {
  return storeResponse(async () => {
    checkOrigin(request);
    const existing = readGuestSessionFromRequest(request);
    const order = await placeCodOrder(await readJson(request, 32_000), existing?.cid);
    const guestToken = order.customerId
      ? createGuestToken({ cid: order.customerId, name: order.customer.name, phone: order.customer.phone })
      : null;

    const headers = new Headers({
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    });
    if (guestToken) {
      headers.append("Set-Cookie", buildGuestSetCookieHeader(guestToken, request));
    }

    return Response.json(
      {
        order,
        ...(guestToken ? { guestToken } : {}),
        profile: { name: order.customer.name, phone: order.customer.phone },
      },
      { status: 201, headers },
    );
  });
}
