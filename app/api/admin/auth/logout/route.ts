import { NextResponse } from "next/server";
import { adminCookieName, sameAdminOrigin } from "@/lib/admin-auth";

export async function POST(request: Request) {
  if (!sameAdminOrigin(request)) return NextResponse.json({ error: "Request was declined." }, { status: 403 });
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(adminCookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
