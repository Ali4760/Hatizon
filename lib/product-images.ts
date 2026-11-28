// Shared by server validation and browser rendering. External catalog images are
// restricted to Markaz's image CDN and its documented export-image wrapper.
export function markazImageUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || /[\\\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if ((url.hostname === "www.markaz.app" || url.hostname === "markaz.app") &&
        /^\/api\/export\/image\/[^/]+$/.test(url.pathname)) {
      const sources = url.searchParams.getAll("src");
      if (sources.length !== 1) return null;
      const source = new URL(sources[0]);
      if (source.hostname !== "static.markaz.app") return null;
      return markazImageUrl(source.href);
    }
    if (url.hostname !== "static.markaz.app" || url.search ||
        !/^\/appContentImages\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:webp|avif|png|jpe?g)$/i.test(url.pathname)) return null;
    url.hash = "";
    return url.href;
  } catch { return null; }
}

export function catalogImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (/^\/products\/[a-z0-9_-]+\.(?:avif|webp|png|jpe?g)$/i.test(value) || /^\/media\/[a-f0-9]{64}\.webp$/.test(value)) return value;
  return markazImageUrl(value);
}
