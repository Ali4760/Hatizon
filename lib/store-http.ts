import { StoreError } from "./store-errors";
import { isLocalPreview } from "./delivery";

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: {
    "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow",
  } });
}

export async function storeResponse(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StoreError) return json({ error: error.message, quote: error.quote }, error.status);
    console.error("A Hatizon commerce request failed:", error instanceof Error ? error.message : error);
    return json({ error: "The store could not complete this request. Please try again" }, 500);
  }
}

export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const target = new URL(request.url);
  const source = origin ? URL.parse(origin) : null;
  const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);
  const previewAlias = isLocalPreview() && source && loopback.has(source.hostname) && loopback.has(target.hostname)
    && source.protocol === target.protocol && source.port === target.port;
  const allowedOrigins = (process.env.HAZITON_ORIGIN || "").split(",").map((entry) => entry.trim()).filter(Boolean);
  const trustedOrigin = origin === target.origin || (origin !== null && allowedOrigins.includes(origin)) || previewAlias;
  if ((origin && !trustedOrigin) || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new StoreError("This action must be submitted from Hatizon", 403);
  }
}

export async function readJson(request: Request, maxBytes = 128_000): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    throw new StoreError("Send this request as JSON", 415);
  }
  if (Number(request.headers.get("content-length")) > maxBytes) throw new StoreError("Request is too large", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new StoreError("Request data is required");
  let size = 0;
  let contents = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new StoreError("Request is too large", 413);
      }
      contents += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(contents + decoder.decode());
  } catch (error) {
    if (error instanceof StoreError) throw error;
    throw new StoreError("Request contains invalid JSON");
  } finally {
    reader.releaseLock();
  }
}
