import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import path from "node:path";
import sharp from "sharp";

export const maxImageBytes = 5 * 1024 * 1024;

function mediaFolder() {
  return path.resolve(/* turbopackIgnore: true */ process.env.HAZITON_MEDIA_DIR || ".haziton/media");
}

export async function saveCatalogPhoto(bytes: Buffer) {
  if (!bytes.length || bytes.length > maxImageBytes) throw new Error("Use an image under 5 MB.");
  const source = sharp(bytes, { failOn: "warning", limitInputPixels: 20_000_000 });
  const metadata = await source.metadata();
  if (!metadata.format || !["jpeg", "png", "webp", "avif", "heif"].includes(metadata.format) ||
      (metadata.pages ?? 1) !== 1) throw new Error("Use a still JPEG, PNG, WebP, or AVIF photo.");
  const image = await source.rotate().resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer();
  const name = `${createHash("sha256").update(image).digest("hex")}.webp`;
  const folder = mediaFolder();
  await mkdir(folder, { recursive: true });
  try {
    await writeFile(path.join(folder, name), image, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  return `/media/${name}`;
}

export async function loadCatalogPhoto(name: string) {
  if (!/^[a-f0-9]{64}\.webp$/.test(name)) return null;
  try {
    return await readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ mediaFolder(), name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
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
