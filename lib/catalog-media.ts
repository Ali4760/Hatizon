import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import sharp from "sharp";
import { hatizonPhotoBase } from "./product-images";

export const maxImageBytes = 5 * 1024 * 1024;

const photoRepo = "Ali4760/Hatizon-images";

// Photos are converted to a small WebP, committed to the public Hatizon-images GitHub repo,
// and served through the jsDelivr CDN. The file name is the image hash, so each photo has one stable URL.
export async function saveCatalogPhoto(bytes: Buffer) {
  if (!bytes.length || bytes.length > maxImageBytes) throw new Error("Use an image under 5 MB.");
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Photo uploads are not set up. Add the GITHUB_TOKEN secret.");
  const source = sharp(bytes, { failOn: "warning", limitInputPixels: 20_000_000 });
  const metadata = await source.metadata();
  if (!metadata.format || !["jpeg", "png", "webp", "avif", "heif"].includes(metadata.format) ||
      (metadata.pages ?? 1) !== 1) throw new Error("Use a still JPEG, PNG, WebP, or AVIF photo.");
  const image = await source.rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer();
  const name = `${createHash("sha256").update(image).digest("hex")}.webp`;

  const headers = {
    Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "hatizon-store",
  };
  const endpoint = `https://api.github.com/repos/${photoRepo}/contents/${name}`;
  const response = await fetch(endpoint, {
    method: "PUT",
    headers,
    body: JSON.stringify({ message: `Add product photo ${name.slice(0, 12)}`, content: image.toString("base64"), branch: "main" }),
    signal: AbortSignal.timeout(20_000),
  });
  // GitHub returns 422 if this exact content-addressed filename already exists on main; verify it's present.
  if (response.status === 422) {
    const existing = await fetch(`${endpoint}?ref=main`, { headers, signal: AbortSignal.timeout(10_000) });
    if (existing.ok) return `${hatizonPhotoBase}${name}`;
  }
  if (response.status !== 201 && response.status !== 200) {
    const detail = await response.json().catch(() => null) as { message?: string } | null;
    const reason = detail?.message ? `: ${detail.message}` : "";
    console.error(`GitHub photo upload failed (${response.status})${reason}`);
    throw new Error(`Photo upload failed (GitHub ${response.status}${reason}).`);
  }
  return `${hatizonPhotoBase}${name}`;
}
function publicV4(address: string) {
  if (isIP(address) !== 4) return false;
  const [a, b, c] = address.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}

export function photoSourceAllowed(value: string) {
  try {
    const url = new URL(value);
    const hosts = (process.env.HAZITON_IMPORT_IMAGE_HOSTS || "").toLowerCase().split(",").map((host) => host.trim());
    return value.length <= 2048 && url.protocol === "https:" && !url.username && !url.password &&
      !url.port && !isIP(url.hostname) && hosts.includes(url.hostname);
  } catch {
    return false;
  }
}

async function fetchCatalogPhoto(value: string) {
  if (!photoSourceAllowed(value)) throw new Error("This image host has not been approved.");
  const url = new URL(value);
  const { address } = await lookup(url.hostname, { family: 4 });
  if (!publicV4(address)) throw new Error("This image source is unavailable.");

  return new Promise<Buffer>((resolve, reject) => {
    const request = get({
      hostname: address,
      servername: url.hostname,
      path: `${url.pathname}${url.search}`,
      headers: { host: url.host, accept: "image/avif,image/webp,image/png,image/jpeg" },
      agent: false,
      signal: AbortSignal.timeout(5000),
    }, (response) => {
      response.once("error", reject);
      if (response.statusCode !== 200 || !/^image\//i.test(String(response.headers["content-type"])) ||
          Number(response.headers["content-length"]) > maxImageBytes) {
        response.destroy();
        reject(new Error("The supplier image could not be downloaded."));
        return;
      }
      let total = 0;
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > maxImageBytes) {
          response.destroy(new Error("The supplier image exceeds 5 MB."));
          return;
        }
        chunks.push(chunk);
      });
      response.once("end", () => resolve(Buffer.concat(chunks, total)));
    });
    request.once("error", reject);
  });
}

export async function importCatalogPhoto(value: string) {
  return saveCatalogPhoto(await fetchCatalogPhoto(value));
}
