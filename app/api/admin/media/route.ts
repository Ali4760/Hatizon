import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { readAdminForm } from "@/lib/admin-body";
import { maxImageBytes, saveCatalogPhoto } from "@/lib/catalog-media";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!await requireAdmin(request)) return NextResponse.json({ error: "Manager access is required." }, { status: 401 });
  if (Number(request.headers.get("content-length")) > maxImageBytes + 16_384) {
    return NextResponse.json({ error: "Use an image under 5 MB." }, { status: 413 });
  }
  try {
    const form = await readAdminForm(request, maxImageBytes);
    const photo = form.get("photo");
    if (!(photo instanceof File) || !photo.size || photo.size > maxImageBytes) {
      return NextResponse.json({ error: "Choose one photo under 5 MB." }, { status: 400 });
    }
    const url = await saveCatalogPhoto(Buffer.from(await photo.arrayBuffer()));
    return NextResponse.json({ url }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.startsWith("Photo upload")) return NextResponse.json({ error: message }, { status: 502 });
    return NextResponse.json({ error: "Use a valid still JPEG, PNG, WebP, or AVIF photo under 5 MB." }, { status: 400 });
  }
}
