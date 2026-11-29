import { MessageCircle, Search } from "lucide-react";
import Link from "next/link";
import { Brand } from "./brand";
import { CartBadge } from "./cart-state";
import { gymCategoryName, storeCategories, techCategoryName, shopLink, shopCategories } from "@/lib/storefront";
import { isLocalPreview } from "@/lib/delivery";
import { listPublishedCategories } from "@/lib/store";
import { defaultWhatsAppNumber, whatsAppChatUrl } from "@/lib/whatsapp";

export async function StoreHeader() {
  const extraCategories = (await listPublishedCategories()).filter((category) => !shopCategories.some((known) => known.toLowerCase() === category.toLowerCase()));
  const chatUrl = whatsAppChatUrl(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || defaultWhatsAppNumber);
  return (
    <header className="store-header">
      <div className="store-notice">{isLocalPreview() ? "Preview catalog" : "Prices in PKR"} <span aria-hidden="true">·</span> Order on WhatsApp · Delivery across Pakistan</div>
      <div className="store-container header-main">
        <Brand />
        <form className="store-search" role="search" action="/shop">
          <label className="sr-only" htmlFor="store-query">Search products</label>
          <input id="store-query" name="q" type="search" maxLength={100} placeholder="Search gym gear, earbuds, chargers…" />
          <button type="submit" aria-label="Search"><Search size={19} aria-hidden="true" /></button>
        </form>
        <div className="header-actions">
          <a className="track-shortcut" href={chatUrl} target="_blank" rel="noopener noreferrer" aria-label="Order or ask on WhatsApp"><MessageCircle size={19} aria-hidden="true" /> <span>WhatsApp</span></a>
          <CartBadge className="header-cart" />
        </div>
      </div>
      <nav aria-label="Store categories" className="store-category-nav">
        <div className="store-container category-nav-inner">
          <Link href="/shop" className="nav-all">Shop all</Link>
          <Link href={shopLink(gymCategoryName)}>{gymCategoryName}</Link>
          <Link href={shopLink(techCategoryName)}>{techCategoryName}</Link>
          {storeCategories.map((category) => <Link key={category.name} href={shopLink(category.name)}>{category.name}</Link>)}
          {extraCategories.map((category) => <Link key={category} href={shopLink(category)}>{category}</Link>)}
        </div>
      </nav>
    </header>
  );
}

export function StoreFooter() {
  return (
    <footer className="store-footer">
      <div className="store-container">
        <div className="footer-grid">
          <div className="footer-brand"><Brand dark /><p>Gym gear, supplements, and everyday tech essentials.</p></div>
          <div><h2>Shop</h2><Link href="/shop">All products</Link>{storeCategories.map((category) => <Link href={shopLink(category.name)} key={category.name}>{category.name}</Link>)}</div>
          <div><h2>Help</h2><Link href="/help/delivery">Delivery</Link><Link href="/help/returns">Returns and warranty</Link><Link href="/help/contact">Contact</Link></div>
          <div><h2>Hatizon</h2><Link href="/help/privacy">Privacy</Link><Link href="/help/terms">Terms</Link></div>
        </div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} Hatizon</span><span>Pakistan <span aria-hidden="true">·</span> PKR</span></div>
      </div>
    </footer>
  );
}
