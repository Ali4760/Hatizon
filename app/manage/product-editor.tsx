"use client";

import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Product, ProductInput, ProductStatus } from "@/lib/commerce";
import { shopCategories } from "@/lib/storefront";
import { errorText, managerApi } from "./manager-api";

type EditorProduct = Omit<ProductInput, "variants"> & {
  variants: Array<Omit<ProductInput["variants"][number], "price"> & { rupees: string }>;
};

function startProduct(product: Product | null): EditorProduct {
  if (product) return { ...product, variants: product.variants.map(({ price, ...variant }) => ({ ...variant, rupees: String(price / 100) })) };
  return {
    name: "", slug: "", description: "", warranty: "", category: "", status: "draft", images: [], specs: {}, source: "own", searchKeywords: [], discountPercent: 0, freeDelivery: false,
    variants: [{ sku: "", name: "Standard", rupees: "", stock: 0 }],
  };
}

export function ProductEditor({ product, categories = shopCategories, close, saved, deleted }: {
  product: Product | null;
  close: () => void;
  saved: (product: Product) => void;
  deleted?: (id: string, name: string) => void;
  categories?: string[];
}) {
  const [model, setModel] = useState(() => startProduct(product));
  const [specText, setSpecText] = useState(Object.entries(model.specs).map(([name, value]) => `${name} = ${value}`).join("\n"));
  const [keywordText, setKeywordText] = useState((model.searchKeywords || []).join(", "));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const canAddPhotos = model.images.length < 12;
  useEffect(() => { heading.current?.focus(); }, []);

  function update<Key extends keyof EditorProduct>(key: Key, value: EditorProduct[Key]) {
    setModel((current) => ({ ...current, [key]: value }));
  }

  function updateVariant(index: number, fields: Partial<EditorProduct["variants"][number]>) {
    setModel((current) => ({ ...current, variants: current.variants.map((variant, position) =>
      index === position ? { ...variant, ...fields } : variant) }));
  }

  async function uploadPhotos(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    setUploading(true);
    const failures: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, 12 - model.images.length)) {
        const body = new FormData();
        body.set("photo", file);
        try {
          const { url } = await managerApi<{ url: string }>("/api/admin/media", { method: "POST", body });
          setModel((current) => current.images.includes(url) ? current : { ...current, images: [...current.images, url] });
        } catch (failure) {
          failures.push(`${file.name} — ${errorText(failure)}`);
        }
      }
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
    if (failures.length) setError(failures.join(" "));
  }

  async function removeProduct() {
    if (!product || busy || !window.confirm(`Delete "${product.name}" permanently?`)) return;
    setError("");
    setBusy(true);
    try {
      await managerApi(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: "DELETE" });
      deleted?.(product.id, product.name);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const specs: Record<string, string> = {};
    for (const line of specText.split("\n").map((row) => row.trim()).filter(Boolean)) {
      const equals = line.indexOf("=");
      if (equals < 1 || !line.slice(equals + 1).trim()) {
        setError("Use a specification key and value with an equals sign on each line.");
        return;
      }
      Object.defineProperty(specs, line.slice(0, equals).trim(), { value: line.slice(equals + 1).trim(), enumerable: true, configurable: true });
    }
    const slug = model.slug.trim() || model.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
    const input: ProductInput = { ...model, slug, specs, searchKeywords: keywordText.split(/[,;\n]/).map((keyword) => keyword.trim()).filter(Boolean), variants: model.variants.map(({ rupees, ...variant }) => ({
      ...variant, price: Math.round(Number(rupees) * 100),
    })) };
    setBusy(true);
    try {
      const path = product ? `/api/admin/products/${encodeURIComponent(product.id)}` : "/api/admin/products";
      const data = await managerApi<{ product: Product }>(path, {
        method: product ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      });
      saved(data.product);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="hz-manager-card hz-product-edit">
      <div className="hz-card-heading">
        <div><h2 ref={heading} tabIndex={-1}>{product ? "Edit product" : "Add product"}</h2><p>Review the listing before publishing it.</p></div>
        <button type="button" className="hz-icon-btn" aria-label="Close product editor" onClick={close}><X size={20} /></button>
      </div>
      <form className="hz-product-form" onSubmit={submit}>
        {error && <p className="hz-manager-error" role="alert">{error}</p>}
        <div className="hz-form-grid">
          <label>Product name<input value={model.name} onChange={(event) => update("name", event.target.value)} required maxLength={140} /></label>
          <label>URL slug<input value={model.slug} onChange={(event) => update("slug", event.target.value)} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={100} placeholder="Generated from the product name" /></label>
          <label>Category<input aria-label="Category" aria-describedby="product-category-help" list="haziton-catalog-categories" value={model.category} maxLength={80} required onChange={(event) => update("category", event.target.value)} />
            <datalist id="haziton-catalog-categories">{categories.map((label) => <option key={label} value={label} />)}</datalist>
            <small id="product-category-help">Choose the category where this product should appear, or enter a new one. Confirm imported categories before publishing.</small>
          </label>
          <label>Product status<select value={model.status} onChange={(event) => update("status", event.target.value as ProductStatus)}>
            <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
          </select></label>
          <label>Warranty<input value={model.warranty} onChange={(event) => update("warranty", event.target.value)} maxLength={160} placeholder="12 months, brand warranty" /></label>
          <label>{model.source === "markaz" ? "Markaz product reference" : "Product reference (optional)"}<input type="url" value={model.sourceUrl || ""} onChange={(event) => update("sourceUrl", event.target.value || undefined)} maxLength={1500} placeholder="https://" /></label>
          <label className="hz-field-wide">Description<textarea value={model.description} onChange={(event) => update("description", event.target.value)} maxLength={8000} rows={4} /></label>
          <label className="hz-field-wide">Search keywords<input aria-label="Search keywords" aria-describedby="product-keywords-help" value={keywordText} onChange={(event) => setKeywordText(event.target.value)} maxLength={2400} placeholder="wireless earbuds, Bluetooth, handsfree" />
            <small id="product-keywords-help">Separate up to 30 related names, features, or local search words with commas.</small></label>
          <label className="hz-field-wide">Specifications<textarea value={specText} onChange={(event) => setSpecText(event.target.value)} rows={3} placeholder={"Connector = USB-C\nLength = 1 metre"} /></label>
        </div>
        <div className="hz-product-section hz-product-offers">
          <h3>Discount and delivery</h3>
          <label>Product discount (%)<input type="number" inputMode="numeric" min="0" max="99" step="1" required value={model.discountPercent ?? 0}
            onChange={(event) => update("discountPercent", Number(event.target.value))} /></label>
          <p>Keep the regular price on each variant below. The largest product, category, or site-wide discount applies once.</p>
          <label className="hz-checkbox-label"><input type="checkbox" checked={model.freeDelivery ?? false} onChange={(event) => update("freeDelivery", event.target.checked)} />Free delivery for this product</label>
          <p>Delivery is free when every item in the cart has free delivery. Mixed carts use the normal delivery charge for the other items.</p>
        </div>
        <div className="hz-product-section">
          <div className="hz-card-heading"><div><h3>Photos</h3><p>The first photo appears on catalog cards. Uploaded photos save to Hatizon’s image repo automatically.</p></div>
            <button type="button" className="hz-btn" disabled={!canAddPhotos || uploading} onClick={() => fileInput.current?.click()}>
              <ImagePlus size={18} aria-hidden="true" />{uploading ? "Uploading…" : "Upload photos"}
            </button>
            <input hidden ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(event) => void uploadPhotos(event.target.files)} />
          </div>
          {model.images.length > 0 && <div className="hz-product-gallery">{model.images.map((image, position) => (
            <div className="hz-photo" key={`${image}-${position}`}>
              <img src={image} alt={`Product photo ${position + 1}`} width={76} height={76} referrerPolicy="no-referrer" />
              <button type="button" className="hz-icon-btn" aria-label={`Remove photo ${position + 1}`} onClick={() => update("images", model.images.filter((_, index) => index !== position))}><X size={14} /></button>
            </div>
          ))}</div>}
        </div>
        <div className="hz-product-section">
          <div className="hz-card-heading"><div><h3>Variants and stock</h3><p>{model.source === "markaz" ? "Confirm current Markaz availability, then set the PKR selling price and available quantity (set 0 to mark sold out)." : "Set a selling price and available quantity for each SKU (set 0 to mark sold out)."}</p></div>
            <button type="button" className="hz-btn" disabled={model.variants.length >= 40} onClick={() => update("variants", [...model.variants, { name: "", sku: "", rupees: "", stock: 0 }])}>
              <Plus size={18} aria-hidden="true" /> Add variant
            </button>
          </div>
          {model.variants.map((variant, index) => <div key={variant.id || index} className="hz-variant-row">
            <label>Variant name<input value={variant.name} onChange={(event) => updateVariant(index, { name: event.target.value })} maxLength={120} required /></label>
            <label>SKU<input value={variant.sku} onChange={(event) => updateVariant(index, { sku: event.target.value })} maxLength={80} required /></label>
            <label>Price in PKR<input type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" value={variant.rupees} onChange={(event) => updateVariant(index, { rupees: event.target.value })} required /></label>
            <label>Stock<input type="number" inputMode="numeric" min="0" max="1000000" step="1" value={variant.stock} onChange={(event) => updateVariant(index, { stock: Number(event.target.value) })} required /></label>
            {model.variants.length > 1 && !variant.id && <button type="button" className="hz-icon-btn" aria-label={`Remove variant ${index + 1}`} onClick={() => update("variants", model.variants.filter((_, position) => position !== index))}><X size={18} /></button>}
            {variant.sourceSku && <small className="hz-variant-source">Supplier SKU {variant.sourceSku}</small>}
          </div>)}
        </div>
        {error && <p className="hz-manager-error" role="alert">{error}</p>}
        <div className="hz-form-actions hz-form-actions-split">
          {product && deleted ? (
            <button type="button" className="hz-btn hz-danger" disabled={busy || uploading} onClick={() => void removeProduct()}>
              <Trash2 size={17} aria-hidden="true" /> Delete product
            </button>
          ) : <span />}
          <div className="hz-form-actions-group">
            <button type="button" className="hz-btn" onClick={close}>Cancel</button>
            <button type="submit" className="hz-btn hz-primary" disabled={busy || uploading}>{busy ? "Saving…" : model.status === "published" ? "Save and publish" : "Save product"}</button>
          </div>
        </div>
      </form>
    </section>
  );
}
