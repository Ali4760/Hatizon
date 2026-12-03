import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import ExcelJS from "exceljs";
import type { ProductInput } from "@/lib/commerce";
import { shopCategories } from "@/lib/storefront";

export const maxSupplierFileBytes = 2 * 1024 * 1024;
const maxRows = 1500;
const maxColumns = 160;
const maxExpandedWorkbook = 12 * 1024 * 1024;

type Draft = { product: ProductInput; photoSources: string[] };
export type SupplierPreview = { drafts: Draft[]; warnings: string[] };

function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closedQuote = false;

  function pushField() {
    if (row.length >= maxColumns) throw new Error("The file has too many columns.");
    row.push(field);
    field = "";
    closedQuote = false;
  }

  function pushRow() {
    pushField();
    if (rows.length >= maxRows) throw new Error("Import up to 1,499 data rows at a time.");
    if (row.some(Boolean)) rows.push(row);
    row = [];
  }

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        field += character;
      }
    } else if (character === '"' && !field && !closedQuote) {
      quoted = true;
    } else if (character === ",") {
      pushField();
    } else if (character === "\n" || character === "\r") {
      pushRow();
      if (character === "\r" && text[index + 1] === "\n") index += 1;
    } else if (closedQuote || character === '"') {
      throw new Error("The CSV contains an invalid quoted field.");
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("The CSV has an unclosed quoted field.");
  if (field || row.length) pushRow();
  return rows;
}

function checkWorkbookArchive(bytes: Buffer) {
  let end = bytes.length - 22;
  while (end >= 0 && bytes.length - end <= 65_557) {
    if (bytes.readUInt32LE(end) === 0x06054b50 && end + 22 + bytes.readUInt16LE(end + 20) === bytes.length) break;
    end -= 1;
  }
  if (end < 0 || bytes.length - end > 65_557 || bytes.readUInt32LE(end + 4) !== 0) {
    throw new Error("The XLSX archive is invalid.");
  }
  const count = bytes.readUInt16LE(end + 10);
  const centralStart = bytes.readUInt32LE(end + 16);
  let offset = centralStart;
  let expanded = 0;
  if (!count || count > 160 || count !== bytes.readUInt16LE(end + 8) ||
      centralStart + bytes.readUInt32LE(end + 12) !== end) throw new Error("The XLSX archive is too complex.");
  for (let entry = 0; entry < count; entry += 1) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50) throw new Error("Invalid XLSX archive entry.");
    const flags = bytes.readUInt16LE(offset + 8);
    const method = bytes.readUInt16LE(offset + 10);
    const compressed = bytes.readUInt32LE(offset + 20);
    const uncompressed = bytes.readUInt32LE(offset + 24);
    const local = bytes.readUInt32LE(offset + 42);
    expanded += uncompressed;
    if ((flags & 1) || ![0, 8].includes(method) || expanded > maxExpandedWorkbook ||
        local + 30 > centralStart || bytes.readUInt32LE(local) !== 0x04034b50) {
      throw new Error("The XLSX archive contains unsupported or oversized data.");
    }
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    if (start + compressed > centralStart) throw new Error("Invalid XLSX archive bounds.");
    const content = bytes.subarray(start, start + compressed);
    const size = method === 8 ? inflateRawSync(content, { maxOutputLength: Math.max(1, uncompressed) }).length : content.length;
    if (size !== uncompressed) throw new Error("Invalid XLSX archive size.");
    offset += 46 + bytes.readUInt16LE(offset + 28) + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
  if (offset !== end) throw new Error("Invalid XLSX archive entries.");
}

function cellText(value: ExcelJS.CellValue): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (value && typeof value === "object") {
    if ("hyperlink" in value && typeof value.hyperlink === "string" && value.hyperlink.trim()) return value.hyperlink;
    if ("text" in value) {
      if (typeof value.text === "string") return value.text;
      if (value.text && typeof value.text === "object" && "richText" in value.text) {
        return (value.text as { richText: Array<{ text: string }> }).richText.map((item) => item.text).join("");
      }
    }
    if ("richText" in value && Array.isArray(value.richText)) return value.richText.map((item) => item.text).join("");
    if ("result" in value && (typeof value.result === "string" || typeof value.result === "number")) return String(value.result);
  }
  return "";
}

async function readRows(filename: string, bytes: Buffer) {
  if (!bytes.length || bytes.length > maxSupplierFileBytes) throw new Error("Use a CSV or XLSX file under 2 MB.");
  if (/\.csv$/i.test(filename)) return csvRows(new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, ""));
  if (!/\.xlsx$/i.test(filename)) throw new Error("Choose a CSV or XLSX file.");
  checkWorkbookArchive(bytes);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount > maxRows || sheet.columnCount > maxColumns) {
    throw new Error("Use one sheet with up to 1,499 rows and 160 columns.");
  }

  return Array.from({ length: sheet.rowCount }, (_, rowIndex) => {
    return Array.from({ length: sheet.columnCount }, (_, columnIndex) => cellText(sheet.getRow(rowIndex + 1).getCell(columnIndex + 1).value));
  });
}

function cleanText(value: string, limit: number) {
  return value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ").replace(/&(?:amp|quot|apos|nbsp|lt|gt);/gi, (entity) => ({
      "&amp;": "&", "&quot;": '"', "&apos;": "'", "&nbsp;": " ", "&lt;": "<", "&gt;": ">",
    }[entity.toLowerCase()] || entity)).replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ").trim().slice(0, limit);
}

function readPrice(text: string) {
  const normalized = text.trim().replace(/^(?:PKR|RS\.?)\s*/i, "");
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(normalized)) return 0;
  const [rupees, fraction = ""] = normalized.replace(/,/g, "").split(".");
  const price = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(price) && price <= 100_000_000 ? price : 0;
}

function candidateCategory(category: string, productName: string) {
  const label = category.trim();
  const known = shopCategories.find((entry) => entry.toLowerCase() === label.toLowerCase());
  if (known) return known;
  const text = `${category} ${productName}`;
  if (/pre[\s-]*workout/i.test(text)) return "Pre-workout";
  if (/\bprotein\b|\bwhey\b/i.test(text)) return "Protein";
  if (/lifting.?belt|weight.?lifting.?belt|waist.?belt/i.test(text)) return "Lifting Belts";
  if (/training.?gloves|gym.?gloves|lifting.?gloves/i.test(text)) return "Training Gloves";
  if (/lifting.?straps|hand.?straps/i.test(text)) return "Lifting Straps";
  if (/wrist.?wraps/i.test(text)) return "Wrist Wraps";
  if (/\bshaker\b/i.test(text)) return "Shakers";
  if (/knee.?sleeves/i.test(text)) return "Knee Sleeves";
  if (/earbud|headphone|headset|handsfree|hands.free|earphone|audio|speaker/i.test(text)) return "Audio";
  if (/smart.?watch|wearable|fitness band/i.test(text)) return "Smartwatches";
  if (/charg|cable|power bank/i.test(text)) return "Cables & Charging";
  return label.slice(0, 80).trimEnd() || "Uncategorized";
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function photoUrls(value: string) {
  return value.trim().split(/[\r\n|]+|,\s*(?=https?:\/\/)/i).map((url) => url.trim()).filter((url) => {
    try {
      const parsed = new URL(url);
      return url.length <= 2048 && parsed.protocol === "https:" && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  });
}

function slugPart(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function findPhotoColumns(header: string[]) {
  const exactNames = new Set(["imagesrc", "imageurl", "imageurls", "images", "photourl", "photourls", "photos", "variantimage", "image", "picture", "productimage", "productimages"]);
  const found: number[] = [];
  header.forEach((col, index) => {
    if (exactNames.has(col) || /^(?:image|photo|img|picture)\d*$/.test(col)) found.push(index);
  });
  return found;
}

export async function parseSupplierUpload(filename: string, bytes: Buffer, source: "markaz" | "supplier"): Promise<SupplierPreview> {
  const rows = await readRows(filename, bytes);
  const header = rows.shift()?.map(normalize) ?? [];
  const indexOf = (...names: string[]) => names.map(normalize).map((key) => header.indexOf(key)).find((index) => index >= 0);
  const indexes = {
    id: indexOf("Product ID", "Handle", "Parent", "Product code"),
    name: indexOf("Title", "Name", "Product name", "Product title"),
    desc: indexOf("Body (HTML)", "Description", "Product description", "Short description"),
    type: indexOf("Type"),
    category: indexOf("Product type", "Category", "Categories", "Type"),
    tags: indexOf("Tags", "Search keywords", "Keywords"),
    sku: indexOf("Variant SKU", "SKU", "Source SKU", "Supplier SKU"),
    price: indexOf("Selling price (PKR)", "Your selling price", "Selling price", "Variant price", "Regular price", "Retail price (PKR)", "Price (PKR)", "Price"),
    warranty: indexOf("Warranty"),
    options: [indexOf("Variant name", "Variant", "Option1 Value", "Attribute 1 value(s)"),
      indexOf("Option2 Value", "Attribute 2 value(s)"), indexOf("Option3 Value", "Attribute 3 value(s)")],
    photos: findPhotoColumns(header),
    url: indexOf("Product URL", "Source URL"),
  };
  if (indexes.name === undefined || indexes.sku === undefined || indexes.price === undefined) {
    throw new Error("Missing product name, SKU, or selling price. Use a Markaz export or the supplier template.");
  }

  const groups = new Map<string, Draft>();
  const aliases = new Map<string, string>();
  const productDetails = new Map<string, string[]>();
  const groupPhotos = new Map<string, string[]>();
  const warnings: string[] = [];
  const seenSkus = new Set<string>();
  const value = (row: string[], index: number | undefined) => index === undefined ? "" : (row[index] || "").trim();

  let lastRowId = "";
  for (const row of rows) {
    const rawId = value(row, indexes.id);
    const sku = value(row, indexes.sku);
    const name = value(row, indexes.name);
    const id = rawId || (!sku && !name ? lastRowId : "");
    if (rawId) lastRowId = rawId;
    const markazId = /^MKZ-([^-]+)-.+$/i.exec(sku)?.[1];
    if (id && markazId) aliases.set(id, markazId);
    if (name && (id || sku)) {
      if (id) productDetails.set(id, row);
      if (sku) productDetails.set(sku, row);
    }
    const photos = indexes.photos.flatMap((index) => photoUrls(value(row, index)));
    const photoKey = markazId || (id ? aliases.get(id) || id : "");
    if (photos.length) {
      if (id) groupPhotos.set(id, [...(groupPhotos.get(id) || []), ...photos].slice(0, 48));
      if (photoKey && photoKey !== id) groupPhotos.set(photoKey, [...(groupPhotos.get(photoKey) || []), ...photos].slice(0, 48));
    }
  }

  let currentRowId = "";
  for (const [rowIndex, row] of rows.entries()) {
    const rawSku = value(row, indexes.sku);
    const rawId = value(row, indexes.id);
    const id = rawId || currentRowId;
    if (rawId) currentRowId = rawId;
    const type = value(row, indexes.type).toLowerCase();
    if (!rawSku && !value(row, indexes.price)) continue;
    if (type === "variable") continue;
    const markazId = /^MKZ-([^-]+)-.+$/i.exec(rawSku)?.[1];
    const groupKey = (markazId || aliases.get(id) || id || rawSku).slice(0, 120);
    const parent = productDetails.get(id) || [];
    const name = cleanText(value(row, indexes.name) || value(parent, indexes.name), 140);
    const price = readPrice(value(row, indexes.price));
    if (!rawSku || rawSku.length > 90 || !groupKey || !name || !price) {
      warnings.push(`Row ${rowIndex + 2} needs a name, SKU, and valid PKR selling price.`);
      continue;
    }

    const hash = createHash("sha256").update(`${source}/${groupKey}`).digest("hex").slice(0, 12);
    const sourceUrl = value(row, indexes.url) || value(parent, indexes.url);
    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        product: {
          name,
          slug: `${slugPart(name).slice(0, 55) || "product"}-${hash}`,
          category: candidateCategory((value(row, indexes.category) || value(parent, indexes.category)).replace(/^(?:simple|variable|variation)$/i, ""), name),
          description: cleanText(value(row, indexes.desc) || value(parent, indexes.desc), 8000),
          warranty: cleanText(value(row, indexes.warranty) || value(parent, indexes.warranty), 160),
          status: "draft",
          images: [],
          specs: {},
          source,
          searchKeywords: (value(row, indexes.tags) || value(parent, indexes.tags)).split(/[,;|]/).map((tag) => cleanText(tag, 80)).filter(Boolean).slice(0, 30),
          sourceId: groupKey,
          sourceUrl: sourceUrl.length <= 1500 ? photoUrls(sourceUrl)[0] || undefined : undefined,
          variants: [],
        },
        photoSources: [],
      });
    }
    const group = groups.get(groupKey)!;
    if (seenSkus.has(rawSku)) {
      warnings.push(`Row ${rowIndex + 2} repeats supplier SKU ${rawSku}.`);
      continue;
    }
    if (group.product.variants.length >= 40) throw new Error("A supplier product contains more than 40 variants.");
    const variantHash = createHash("sha256").update(`${source}/${rawSku}`).digest("hex").slice(0, 16);
    const variantName = indexes.options.map((index) => cleanText(value(row, index), 45))
      .filter((option) => option && !/^default(?: title)?$/i.test(option)).join(" / ").slice(0, 120);
    group.product.variants.push({
      sku: `HZ-${variantHash.toUpperCase()}`,
      name: variantName || (group.product.variants.length ? cleanText(rawSku, 90) : "Standard"),
      price,
      stock: 0,
      sourceSku: cleanText(rawSku, 90),
    });
    seenSkus.add(rawSku);
    group.photoSources = [...new Set([
      ...group.photoSources,
      ...(groupPhotos.get(id) || []),
      ...(groupPhotos.get(groupKey) || []),
      ...indexes.photos.flatMap((index) => photoUrls(value(row, index))),
    ])].slice(0, 12);
  }
  const drafts = [...groups.values()].filter((item) => item.product.variants.length);
  if (drafts.length > 50) throw new Error("Import up to 50 products at a time.");
  if (warnings.length > 25) warnings.splice(25, warnings.length - 25, "Additional rows need review.");
  return { drafts, warnings };
}
