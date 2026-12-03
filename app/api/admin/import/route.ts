import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { readAdminForm } from "@/lib/admin-body";
import { importCatalogPhoto, photoSourceAllowed } from "@/lib/catalog-media";
import { importProductDrafts } from "@/lib/store";
import { maxSupplierFileBytes, parseSupplierUpload } from "@/lib/supplier-import";
import { markazImageUrl } from "@/lib/product-images";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!await requireAdmin(request)) return NextResponse.json({ error: "Manager access is required." }, { status: 401 });
  if (Number(request.headers.get("content-length")) > maxSupplierFileBytes + 16_384) {
    return NextResponse.json({ error: "Use a CSV or XLSX file under 2 MB." }, { status: 413 });
  }
  const form = await readAdminForm(request, maxSupplierFileBytes).catch(() => null);
  const file = form?.get("file");
  const source = form?.get("source");
  const mode = form?.get("mode");
  if (!(file instanceof File) || !file.size || file.size > maxSupplierFileBytes ||
      (source !== "markaz" && source !== "supplier") || (mode !== "preview" && mode !== "import")) {
    return NextResponse.json({ error: "Choose a supplier and a valid CSV or XLSX file under 2 MB." }, { status: 400 });
  }
  let preview: Awaited<ReturnType<typeof parseSupplierUpload>>;
  try {
    preview = await parseSupplierUpload(file.name, Buffer.from(await file.arrayBuffer()), source);
  } catch (error) {
    const reason = error instanceof Error && !/ENOENT|[\\/]:/.test(error.message) ? error.message : "The file could not be read.";
    return NextResponse.json({ error: reason }, { status: 422 });
  }
  const photoUrls = [...new Set(preview.drafts.flatMap(({ photoSources }) => photoSources))];
  const directImages = source === "markaz";
  const approvedUrls = photoUrls.filter((url) => directImages ? Boolean(markazImageUrl(url)) : photoSourceAllowed(url));
  const rejectedUrls = photoUrls.filter((url) => !(directImages ? markazImageUrl(url) : photoSourceAllowed(url))).slice(0, 5);
  if (mode === "preview") {
    return NextResponse.json({
      products: preview.drafts.map(({ product, photoSources }) => ({ name: product.name, variants: product.variants.length,
        images: photoSources.filter((url) => directImages ? Boolean(markazImageUrl(url)) : photoSourceAllowed(url)).length,
        price: product.variants[0].price })),
      warnings: preview.warnings,
      approvedImages: approvedUrls.length,
      imageCount: photoUrls.length,
      rejectedUrls,
      imageMode: directImages ? "direct" : "download",
    });
  }
  if (form?.get("permission") !== "yes") {
    return NextResponse.json({ error: "Confirm that Hatizon has permission to use this supplier data." }, { status: 400 });
  }
  const images = new Map<string, string>();
  if (directImages) for (const url of approvedUrls) images.set(url, markazImageUrl(url)!);
  const batch = directImages ? [] : approvedUrls.slice(0, 24);
  for (let start = 0; start < batch.length; start += 4) {
    await Promise.all(batch.slice(start, start + 4).map(async (url) => {
      const path = await importCatalogPhoto(url).catch(() => null);
      if (path) images.set(url, path);
    }));
  }
  try {
    const result = await importProductDrafts(preview.drafts.map(({ product, photoSources }) => ({
      ...product,
      images: photoSources.flatMap((url) => images.get(url) ?? []),
    })), { fillMissingImages: directImages });
    return NextResponse.json({ ...result, importedImages: directImages ? 0 : images.size,
      linkedImages: directImages ? new Set(images.values()).size : 0, missingImages: photoUrls.length - images.size,
      warnings: preview.warnings });
  } catch {
    return NextResponse.json({ error: "Products could not be saved. Review the preview and try again." }, { status: 422 });
  }
}
