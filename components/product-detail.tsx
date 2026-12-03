"use client";

import { ChevronDown, PackageOpen, Truck } from "lucide-react";
import { CatalogImage } from "./catalog-image";
import { useEffect, useState } from "react";
import { formatPkr, type Variant } from "@/lib/commerce";
import { findCityDelivery, type DeliveryZone } from "@/lib/delivery";
import { AddToCartButton, BuyNowButton } from "./cart-state";
import { readDeliveryCity, rememberDeliveryCity } from "./cart-ui";

export function ProductGallery({ images, name }: { images: string[]; name: string }) {
  const [active, setActive] = useState(0);
  const image = images[active] ?? images[0];
  return (
    <div>
      <div className="detail-art">
        {image ? <CatalogImage src={image} alt={`${name}${images.length > 1 ? `, photo ${active + 1}` : ""}`} fill preload={active === 0} sizes="(max-width: 650px) 94vw, 52vw" /> : <PackageOpen size={48} strokeWidth={1.35} aria-hidden="true" />}
      </div>
      {images.length > 1 && <div className="detail-thumbnails" aria-label="Product photos">
        {images.map((src, index) => <button key={src + index} type="button" aria-label={`Show photo ${index + 1}`} aria-pressed={index === active} onClick={() => setActive(index)}>
          <CatalogImage src={src} alt="" fill sizes="44px" />
        </button>)}
      </div>}
    </div>
  );
}

export function ProductPurchase({ variants, name, image, images = [] }: { variants: Variant[]; name: string; image?: string; images?: string[] }) {
  const [selected, setSelected] = useState((variants.find((variant) => variant.stock > 0) ?? variants[0])?.sku);
  const variant = variants.find((entry) => entry.sku === selected) ?? variants[0];
  if (!variant) return <p className="store-muted">Currently unavailable</p>;

  const showVariantThumbs = variants.length > 1 && images.length > 1;

  return (
    <div>
      <div className="variant-price-line" aria-live="polite">
        <span className="variant-price">{formatPkr(variant.price)}</span>
        {variant.originalPrice && variant.originalPrice > variant.price && <span className="product-original-price"><del>{formatPkr(variant.originalPrice)}</del> {variant.discountPercent}% off</span>}
        <span className={`variant-stock${variant.stock > 0 ? "" : " sold-out"}`}>{variant.stock > 0 ? "In stock" : "Sold out"}</span>
      </div>
      {variants.length > 1 && <fieldset className="variant-options">
        <legend>Options</legend>
        <div className="variant-option-row">
          {variants.map((entry, idx) => (
            <button type="button" key={entry.sku} aria-pressed={entry.sku === variant.sku} onClick={() => setSelected(entry.sku)}>
              {showVariantThumbs && images[idx] && (
                <CatalogImage src={images[idx]} alt="" width={22} height={22} className="variant-swatch" />
              )}
              <span>{entry.name}{entry.stock === 0 ? " · Sold out" : ""}</span>
            </button>
          ))}
        </div>
      </fieldset>}
      <div className="detail-buy-actions"><AddToCartButton className="store-button store-button-quiet detail-add-button" disabled={variant.stock === 0} item={{ sku: variant.sku, name, image, variant: variant.name, unitPrice: variant.price }}>
        {variant.stock === 0 ? "Sold out" : "Add to cart"}
      </AddToCartButton><BuyNowButton disabled={variant.stock === 0} item={{ sku: variant.sku, name, image, variant: variant.name, unitPrice: variant.price }} /></div>
    </div>
  );
}

export function ProductDescription({ description }: { description: string }) {
  if (!description.trim()) return null;
  return (
    <details className="detail-description-box">
      <summary>
        <span>Product description</span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <p className="detail-description">{description}</p>
    </details>
  );
}

export function DeliveryEstimator({ zones, otherCity, freeDelivery = false }: { zones: Record<string, DeliveryZone>; otherCity?: DeliveryZone; freeDelivery?: boolean }) {
  const [city, setCity] = useState("");
  useEffect(() => { setCity(readDeliveryCity()); }, []);
  const quote = findCityDelivery(city, zones, otherCity);
  return (
    <div className="delivery-selector">
      <h2><Truck size={18} aria-hidden="true" /> Cash on Delivery</h2>
      {freeDelivery && <p className="product-free-delivery">Free shipping for this product.</p>}
      {otherCity || Object.keys(zones).length ? <>
        <label>Delivery city<input name="city" autoComplete="address-level2" placeholder="Enter your city" value={city} onChange={(event) => { setCity(event.target.value); rememberDeliveryCity(event.target.value); }} maxLength={100} /></label>
        <p aria-live="polite">{quote ? `${freeDelivery ? "Free shipping" : formatPkr(quote.price)} · ${quote.estimate}.` : city.trim() ? "Delivery charges for this city are confirmed when booking." : "Enter your city to estimate delivery."}</p>
      </> : <p>Cash on Delivery across Pakistan. Ping support on WhatsApp for faster delivery.</p>}
    </div>
  );
}
