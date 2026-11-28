import { NextResponse } from "next/server";
import { adminCookieName, adminHostname, adminSessionSeconds, authenticateAdmin, sameAdminOrigin } from "@/lib/admin-auth";
import { readAdminBody } from "@/lib/admin-body";

export const runtime = "nodejs";

const messages: Record<number, string> = {
  400: "Check the sign-in details and try again.",
  401: "The email, password, or authenticator code is incorrect.",
  403: "This account is unavailable here.",
  429: "Too many attempts. Wait a few minutes and try again.",
  503: "Manager access has not been configured.",
};

export async function POST(request: Request) {
  if (!sameAdminOrigin(request)) return NextResponse.json({ error: messages[403] }, { status: 403 });
  let input: unknown;
  try {
    input = JSON.parse((await readAdminBody(request, 4096)).toString("utf8"));
  } catch {
    return NextResponse.json({ error: messages[400] }, { status: 400 });
  }
  const result = await authenticateAdmin(input, adminHostname(request));
  if (result.status !== 200) return NextResponse.json({ error: messages[result.status] }, { status: result.status });
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(adminCookieName, result.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: adminSessionSeconds,
  });
  return response;
}
