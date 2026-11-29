"use client";

import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { HeroBanner, HeroSettings, Product } from "@/lib/commerce";
import { errorText, managerApi } from "./manager-api";

export function BannerPanel({ products, saved }: { products: Product[]; saved: () => void }) {
  const [settings, setSettings] = useState<HeroSettings>({ mode: "auto", productIds: [], banners: [] });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    let active = true;
    managerApi<{ settings: HeroSettings }>("/api/admin/hero")
      .then(({ settings: current }) => {
        if (active) {
          setSettings(current);
          setLoaded(true);
        }
      })
      .catch((failure) => { if (active) setError(errorText(failure)); });
    return () => { active = false; };
  }, []);

  const published = products.filter((product) => product.status === "published" && product.images.length > 0);

  function addBanner() {
    setSettings((current) => ({
      ...current,
      mode: "custom",
      banners: [...current.banners, { id: crypto.randomUUID(), image: "", title: "", subtitle: "", linkUrl: "" }],
    }));
    setNotice("");
  }

  function updateBanner(id: string, fields: Partial<HeroBanner>) {
    setSettings((current) => ({
      ...current,
      banners: current.banners.map((banner) => (banner.id === id ? { ...banner, ...fields } : banner)),
    }));
    setNotice("");
  }

  function removeBanner(id: string) {
    setSettings((current) => ({ ...current, banners: current.banners.filter((banner) => banner.id !== id) }));
    setNotice("");
  }

  function toggleProduct(id: string) {
    setSettings((current) => {
      const exists = current.productIds.includes(id);
      const nextIds = exists ? current.productIds.filter((entry) => entry !== id) : [...current.productIds, id].slice(0, 12);
      return { ...current, mode: "custom", productIds: nextIds };
    });
    setNotice("");
  }

  async function uploadBannerImage(bannerId: string, files: FileList | null) {
    const file = files?.item(0);
    if (!file) return;
    setError("");
    setUploadingId(bannerId);
    try {
      const body = new FormData();
      body.set("photo", file);
      const { url } = await managerApi<{ url: string }>("/api/admin/media", { method: "POST", body });
      updateBanner(bannerId, { image: url });
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setUploadingId(null);
      const input = fileInputs.current[bannerId];
      if (input) input.value = "";
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await managerApi<{ settings: HeroSettings }>("/api/admin/hero", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      setSettings(data.settings);
      setNotice("Homepage hero slider updated.");
      saved();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="hz-manager-card hz-discounts">
      <div className="hz-card-heading">
        <div>
          <h2>Homepage hero slider</h2>
          <p>Choose automatic slides or pick custom banners and featured products for the top slider.</p>
        </div>
      </div>
      {error && <p className="hz-manager-error" role="alert">{error}</p>}
      {notice && <p className="hz-manager-notice" role="status">{notice}</p>}
      {!loaded && !error && <p>Loading hero settings…</p>}

      <form className="hz-discount-form" onSubmit={(event) => void submit(event)}>
        <fieldset disabled={!loaded || busy}>
          <legend>Slider mode</legend>
          <label className="hz-checkbox-label">
            <input type="radio" name="hero-mode" checked={settings.mode === "auto"} onChange={() => { setSettings((s) => ({ ...s, mode: "auto" })); setNotice(""); }} />
            Automatic (rotates published in-stock products)
          </label>
          <label className="hz-checkbox-label">
            <input type="radio" name="hero-mode" checked={settings.mode === "custom"} onChange={() => { setSettings((s) => ({ ...s, mode: "custom" })); setNotice(""); }} />
            Custom (show only the banners and products selected below)
          </label>
        </fieldset>

        <fieldset disabled={!loaded || busy}>
          <legend>Custom banners</legend>
          <p>Upload wide banners (saved to Hatizon-images) or paste an image link, and optionally link to a product or category.</p>
          {settings.banners.map((banner, index) => (
            <div key={banner.id} className="hz-banner-card">
              <div className="hz-card-heading">
                <strong>Banner {index + 1}</strong>
                <button type="button" className="hz-icon-btn" aria-label={`Remove banner ${index + 1}`} onClick={() => removeBanner(banner.id)}>
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
              <div className="hz-form-grid">
                <label className="hz-field-wide">
                  Image URL *
                  <div className="hz-banner-image-row">
                    <input value={banner.image} onChange={(event) => updateBanner(banner.id, { image: event.target.value })} placeholder="https://..." required maxLength={2048} />
                    <button type="button" className="hz-btn" disabled={uploadingId === banner.id} onClick={() => fileInputs.current[banner.id]?.click()}>
                      <ImagePlus size={17} aria-hidden="true" /> {uploadingId === banner.id ? "Uploading…" : "Upload"}
                    </button>
                    <input hidden ref={(el) => { fileInputs.current[banner.id] = el; }} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void uploadBannerImage(banner.id, event.target.files)} />
                  </div>
                </label>
                <label>Headline (optional)<input value={banner.title} onChange={(event) => updateBanner(banner.id, { title: event.target.value })} maxLength={120} placeholder="New arrivals" /></label>
                <label>Link URL (optional)<input value={banner.linkUrl || ""} onChange={(event) => updateBanner(banner.id, { linkUrl: event.target.value })} maxLength={500} placeholder="/shop?category=Audio" /></label>
                <label className="hz-field-wide">Subtitle (optional)<input value={banner.subtitle || ""} onChange={(event) => updateBanner(banner.id, { subtitle: event.target.value })} maxLength={200} placeholder="Free shipping across Pakistan" /></label>
              </div>
            </div>
          ))}
          <button type="button" className="hz-btn" disabled={settings.banners.length >= 10} onClick={addBanner}>
            <Plus size={18} aria-hidden="true" /> Add banner
          </button>
        </fieldset>

        <fieldset disabled={!loaded || busy}>
          <legend>Featured products ({settings.productIds.length}/12)</legend>
          {published.length === 0 ? (
            <p>Publish products first to feature them in the hero slider.</p>
          ) : (
            <div className="hz-featured-grid">
              {published.map((product) => (
                <label key={product.id} className="hz-checkbox-label hz-featured-item">
                  <input
                    type="checkbox"
                    checked={settings.productIds.includes(product.id)}
                    onChange={() => toggleProduct(product.id)}
                  />
                  <span>{product.name}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>

        <div className="hz-form-actions">
          <button className="hz-btn hz-primary" disabled={!loaded || busy || Boolean(uploadingId)}>
            {busy ? "Saving…" : "Save hero slider"}
          </button>
        </div>
      </form>
    </section>
  );
}
