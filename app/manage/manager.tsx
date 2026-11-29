"use client";

import { Boxes, CheckCheck, FileUp, LayoutDashboard, LogOut, Package, Plus, RefreshCw, Search, Store, Tags } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatPkr, type Product } from "@/lib/commerce";
import { Brand } from "@/components/brand";
import { ImportPanel } from "./import-panel";
import { errorText, managerApi } from "./manager-api";
import { ProductEditor } from "./product-editor";
import { DiscountPanel } from "./discount-panel";
import { shopCategories } from "@/lib/storefront";

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "products", label: "Products", icon: Boxes },
  { id: "import", label: "Import products", icon: FileUp },
  { id: "discounts", label: "Discounts", icon: Tags },
] as const;

type Tab = (typeof tabs)[number]["id"];

function Status({ value }: { value: Product["status"] }) {
  const tone = value === "published" ? "good" : value === "draft" ? "wait" : "neutral";
  return <span className={`hz-status hz-status-${tone}`}>{value}</span>;
}

export function Manager({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const categories = useMemo(() => Array.from(new Set([...shopCategories, ...products.map(({ category }) => category)])), [products]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const catalog = await managerApi<{ products: Product[] }>("/api/admin/products");
      setProducts(catalog.products);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  function navigate(next: Tab) {
    setTab(next);
    setNotice("");
    setError("");
    setEditing(undefined);
  }

  function saveProduct(product: Product) {
    setProducts((current) => [product, ...current.filter((item) => item.id !== product.id)]);
    setEditing(undefined);
    setNotice(`${product.name} saved.`);
    router.refresh();
  }

  async function signOut() {
    setError("");
    try {
      await managerApi("/api/admin/auth/logout", { method: "POST" });
      router.refresh();
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  return <div className="hz-manager hz-workspace">
    <aside className="hz-manager-sidebar">
      <Brand className="hz-manager-logo" />
      <nav aria-label="Manager sections">{tabs.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? "active" : ""}
        type="button" aria-pressed={tab === id} onClick={() => navigate(id)}><Icon size={18} aria-hidden="true" /> {label}</button>)}</nav>
      <div className="hz-sidebar-actions">
        <Link href="/"><Store size={18} aria-hidden="true" /> Storefront</Link>
        <button type="button" onClick={() => void signOut()}><LogOut size={18} aria-hidden="true" /> Sign out</button>
      </div>
    </aside>
    <main className="hz-manager-main">
      <header className="hz-manager-header"><div><h1>{tabs.find(({ id }) => id === tab)!.label}</h1>
        {demo && <p>Local demo workspace</p>}</div>
        <button type="button" className="hz-btn" onClick={() => void reload()} disabled={loading}>
          <RefreshCw size={17} aria-hidden="true" /> {loading ? "Loading…" : "Refresh"}
        </button>
      </header>
      {error && <p className="hz-manager-error" role="alert">{error}</p>}
      {notice && <p className="hz-manager-notice" role="status">{notice}</p>}
      {tab === "overview" && <Overview products={products} navigate={navigate} openProduct={(product) => { navigate("products"); setEditing(product); }} />}
      {tab === "products" && <>
        {editing !== undefined && <ProductEditor key={editing?.id || "new"} product={editing} categories={categories} close={() => setEditing(undefined)} saved={saveProduct} />}
        <Catalog products={products} edit={(product) => { setNotice(""); setError(""); setEditing(product); }}
          onPublished={async (message, publishError) => {
            await reload();
            if (message) setNotice(message);
            if (publishError) setError(publishError);
            router.refresh();
          }} />
      </>}
      {tab === "import" && <ImportPanel imported={reload} addProduct={() => { navigate("products"); setEditing(null); }} showCatalog={() => navigate("products")} />}
      {tab === "discounts" && <DiscountPanel categories={categories} saved={() => router.refresh()} />}
    </main>
  </div>;
}

function Overview({ products, navigate, openProduct }: { products: Product[]; navigate: (tab: Tab) => void; openProduct: (product: Product) => void }) {
  const drafts = products.filter((product) => product.status === "draft");
  const metrics = [
    { name: "Published products", value: products.filter((product) => product.status === "published").length, tab: "products", icon: Boxes },
    { name: "Drafts to review", value: drafts.length, tab: "products", icon: FileUp },
    { name: "Markaz products", value: products.filter((product) => product.source === "markaz").length, tab: "import", icon: Package },
    { name: "My products", value: products.filter((product) => product.source !== "markaz").length, tab: "products", icon: Store },
  ] as const;
  return <>
    <div className="hz-metrics">{metrics.map(({ name, value, icon: Icon, tab }) => <button key={name} type="button" className="hz-metric" onClick={() => navigate(tab)}>
      <Icon size={21} aria-hidden="true" /><strong>{value}</strong><span>{name}</span>
    </button>)}</div>
    <section className="hz-manager-card">
      <div className="hz-card-heading"><div><h2>Drafts waiting to publish</h2><p>Upload photos and set prices, then publish several drafts together in Products.</p></div>
        <button type="button" className="hz-btn" onClick={() => navigate("products")}>Manage products</button></div>
      {drafts.length ? <div className="hz-table-scroll"><table className="hz-manager-table"><thead><tr><th>Product</th><th>Photos</th><th>Starting price</th><th><span className="hz-sr">Action</span></th></tr></thead>
        <tbody>{drafts.slice(0, 5).map((item) => {
          const prices = item.variants.map((variant) => variant.price);
          return <tr key={item.id}>
            <td><strong>{item.name}</strong><small>{item.category} · {item.source === "markaz" ? "Markaz" : "My product"}</small></td>
            <td>{item.images.length}</td>
            <td>{prices.length ? formatPkr(Math.min(...prices)) : "—"}</td>
            <td><button type="button" className="hz-btn hz-small" onClick={() => openProduct(item)}>Review</button></td>
          </tr>;
        })}</tbody>
      </table></div> : <div className="hz-manager-empty"><CheckCheck size={30} aria-hidden="true" /><h3>No pending drafts</h3><p>Add a product or import a Markaz export to start a new batch.</p></div>}
    </section>
  </>;
}

function Catalog({ products, edit, onPublished }: {
  products: Product[];
  edit: (product: Product | null) => void;
  onPublished: (notice: string, error: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((item) => (!filter || item.status === filter) &&
      (!source || (source === "markaz" ? item.source === "markaz" : item.source !== "markaz")) && (!query ||
      [item.name, item.slug, item.category, ...item.variants.flatMap((variant) => [variant.sku, variant.sourceSku || ""])].some((part) => part.toLowerCase().includes(query))));
  }, [filter, source, products, search]);

  const visibleDrafts = useMemo(() => visible.filter((item) => item.status === "draft"), [visible]);
  const selectedIds = useMemo(() => selected.filter((id) => visibleDrafts.some((item) => item.id === id)), [selected, visibleDrafts]);
  const allDraftsSelected = visibleDrafts.length > 0 && selectedIds.length === visibleDrafts.length;

  function toggleOne(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleAllDrafts() {
    setSelected(allDraftsSelected ? [] : visibleDrafts.slice(0, 50).map((item) => item.id));
  }

  async function publishSelected() {
    if (!selectedIds.length || publishing) return;
    setPublishing(true);
    try {
      const result = await managerApi<{ published: string[]; failed: Array<{ name: string; error: string }> }>("/api/admin/products/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      setSelected([]);
      const notice = result.published.length
        ? `Published ${result.published.length} ${result.published.length === 1 ? "product" : "products"} to the store.`
        : "";
      const error = result.failed.length
        ? `Could not publish: ${result.failed.map((entry) => `${entry.name} (${entry.error})`).join("; ")}`
        : "";
      await onPublished(notice, error);
    } catch (failure) {
      await onPublished("", errorText(failure));
    } finally {
      setPublishing(false);
    }
  }

  return <section className="hz-manager-card">
    <div className="hz-card-heading"><div><h2>Product catalog</h2><p>Save products as drafts, upload their photos, then select drafts to publish together.</p></div>
      <div className="hz-catalog-actions">
        {selectedIds.length > 0 && <button type="button" className="hz-btn hz-primary" disabled={publishing} onClick={() => void publishSelected()}>
          <CheckCheck size={18} aria-hidden="true" /> {publishing ? "Publishing…" : `Publish selected (${selectedIds.length})`}
        </button>}
        <button type="button" className="hz-btn hz-primary" onClick={() => edit(null)}><Plus size={18} aria-hidden="true" /> Add product</button>
      </div>
    </div>
    <div className="hz-catalog-search"><label className="hz-search-field"><Search size={18} aria-hidden="true" />
      <span className="hz-sr">Search products</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, category, or SKU" /></label>
      <select aria-label="Product source" value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="">All products</option><option value="own">My products</option><option value="markaz">Markaz products</option>
      </select>
      <select aria-label="Listing status" value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option><option value="archived">Archived</option>
      </select></div>
    {visible.length === 0 ? <div className="hz-manager-empty"><Boxes size={30} aria-hidden="true" /><h3>No matching products</h3><p>Change the filters or add a listing.</p></div>
      : <div className="hz-table-scroll"><table className="hz-manager-table"><thead><tr>
        <th className="hz-check-col">{visibleDrafts.length > 0 && <input type="checkbox" aria-label="Select all drafts" checked={allDraftsSelected} onChange={toggleAllDrafts} />}</th>
        <th>Product</th><th>Starting price</th><th>Stock</th><th>Status</th><th><span className="hz-sr">Action</span></th></tr></thead>
        <tbody>{visible.map((item) => {
          const prices = item.variants.map((variant) => variant.price);
          return <tr key={item.id}>
            <td className="hz-check-col">{item.status === "draft" && <input type="checkbox" aria-label={`Select ${item.name}`} checked={selectedIds.includes(item.id)} onChange={() => toggleOne(item.id)} />}</td>
            <td><div className="hz-catalog-product"><div className="hz-catalog-thumbnail">{item.images[0] ? <img src={item.images[0]} width={44} height={44} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Package size={20} aria-hidden="true" />}</div>
              <div><strong>{item.name}</strong><small>{item.category} · {item.source === "markaz" ? "Markaz" : "My product"}</small></div></div></td>
            <td>{prices.length ? formatPkr(Math.min(...prices)) : "—"}</td><td>{item.variants.reduce((count, variant) => count + variant.stock, 0)}</td>
            <td><Status value={item.status} /></td><td><button type="button" className="hz-btn hz-small" onClick={() => edit(item)}>Edit</button></td>
          </tr>;
        })}</tbody>
      </table></div>}
  </section>;
}
