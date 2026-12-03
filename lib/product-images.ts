// Shared by server validation and browser rendering. External catalog images are
// restricted to Markaz's image CDN and its documented export-image wrapper.
export function markazImageUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || /[\\\u0000-\u001f\u007f]/.test(value)) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if ((url.hostname === "www.markaz.app" || url.hostname === "markaz.app") &&
        /^\/api\/export\/image\/[^/]+$/.test(url.pathname)) {
      const sources = url.searchParams.getAll("src");
      if (sources.length !== 1) return null;
      const source = new URL(sources[0]);
      if (source.hostname !== "static.markaz.app") return null;
      return markazImageUrl(source.href);
    }
    if (url.hostname !== "static.markaz.app" || url.search) return null;
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      return null;
    }
    if (decodedPath.includes("..") || decodedPath.includes("\\")) return null;
    if (!/^\/appContentImages\/(?:[^/]+\/)*[^/]+\.(?:webp|avif|png|jpe?g)$/i.test(decodedPath)) return null;
    url.hash = "";
    return url.href;
  } catch { return null; }
}

// Photos uploaded in the manager panel are stored in the Hatizon-images GitHub repo and served through jsDelivr.
export const hatizonPhotoBase = "https://cdn.jsdelivr.net/gh/Ali4760/Hatizon-images@main/";

export function hatizonPhotoUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith(hatizonPhotoBase)) return null;
  return /^[a-f0-9]{64}\.webp$/.test(value.slice(hatizonPhotoBase.length)) ? value : null;
}

export function catalogImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (/^\/products\/[a-z0-9_-]+\.(?:avif|webp|png|jpe?g)$/i.test(value)) return value;
  return hatizonPhotoUrl(value) ?? markazImageUrl(value);
}
