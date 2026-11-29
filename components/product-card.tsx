import { PackageOpen } from "lucide-react";
import { CatalogImage } from "./catalog-image";
import Link from "next/link";
import { formatPkr, type Product } from "@/lib/commerce";
import { AddToCartButton, BuyNowButton } from "./cart-state";

export function ProductCard({ product, preload = false }: { product: Product; preload?: boolean }) {
  const image = product.images[0];
  const sellable = product.variants.filter((variant) => variant.stock > 0);
  const variant = sellable[0] ?? product.variants[0];
  const prices = (sellable.length ? sellable : product.variants).map((item) => item.price);
  const price = prices.length ? Math.min(...prices) : null;
  const originals = (sellable.length ? sellable : product.variants).map((entry) => entry.originalPrice ?? entry.price);
  const originalPrice = originals.length ? Math.min(...originals) : null;
  const target = `/product/${encodeURIComponent(product.slug)}`;

  return (
    <article className="product-card">
      <Link href={target} className="product-card-art" aria-label={`View ${product.name}`}>
        {image ? <CatalogImage src={image} alt={product.name} fill preload={preload} sizes="(max-width: 800px) 48vw, 24vw" /> : <PackageOpen size={40} strokeWidth={1.35} aria-hidden="true" />}
        {sellable.length === 0 && <span className="stock-label">Sold out</span>}
      </Link>
      <div className="product-card-details">
        <div className="product-card-pricing">
          <p className="product-card-price">{price === null ? "Price unavailable" : `${prices.some((amount) => amount !== price) ? "From " : ""}${formatPkr(price)}`}</p>
          {price !== null && originalPrice !== null && originalPrice > price && (
            <p className="product-original-price"><del>{formatPkr(originalPrice)}</del> <span>-{variant?.discountPercent}%</span></p>
          )}
          {product.freeDelivery && <p className="product-free-delivery">Free shipping</p>}
        </div>

        <div className="product-card-body">
          <h3><Link href={target}>{product.name}</Link></h3>
          <p className="product-card-category">{product.category}</p>
        </div>

        <div className="product-card-footer">
          {variant && product.variants.length === 1 && (
            <div className="product-card-buttons">
              <AddToCartButton disabled={!sellable.length} item={{ sku: variant.sku, name: product.name, image, variant: variant.name, unitPrice: variant.price }} className="store-button store-button-quiet product-card-add" />
              <BuyNowButton disabled={!sellable.length} item={{ sku: variant.sku, name: product.name, image, variant: variant.name, unitPrice: variant.price }} />
            </div>
          )}
          {product.variants.length > 1 && <Link className="store-button store-button-quiet product-choose-options" href={target}>Choose options</Link>}
        </div>
      </div>
    </article>
  );
}
