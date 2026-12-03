"use client";

import { Boxes, CheckCheck, FileUp, Image as ImageIcon, LayoutDashboard, LogOut, Package, Plus, RefreshCw, Search, ShoppingBag, Store, Tags, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatPkr, normalizeOrderStatus, type CodOrder, type Product } from "@/lib/commerce";
import { Brand } from "@/components/brand";
import { BannerPanel } from "./banner-panel";
import { CodOrderPanel } from "./cod-order-panel";
import { ImportPanel } from "./import-panel";
import { errorText, managerApi } from "./manager-api";
import { ProductEditor } from "./product-editor";
import { DiscountPanel } from "./discount-panel";
import { shopCategories } from "@/lib/storefront";

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "products", label: "Products", icon: Boxes },
  { id: "banners", label: "Hero & Banners", icon: ImageIcon },
  { id: "import", label: "Import products", icon: FileUp },
  { id: "discounts", label: "Discounts", icon: Tags },
  { id: "orders", label: "Orders", icon: ShoppingBag },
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
  const [orders, setOrders] = useState<CodOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const categories = useMemo(() => Array.from(new Set([...shopCategories, ...products.map(({ category }) => category)])), [products]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [catalog, queue] = await Promise.all([
        managerApi<{ products: Product[] }>("/api/admin/products"),
        managerApi<{ orders: CodOrder[] }>("/api/admin/orders"),
      ]);
      setProducts(catalog.products);
      setOrders(queue.orders);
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

  function deleteProductFromList(id: string, name: string) {
    setProducts((current) => current.filter((item) => item.id !== id));
    setEditing(undefined);
    setNotice(`${name} deleted.`);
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
      {tab === "overview" && <Overview products={products} orders={orders} navigate={navigate} openProduct={(product) => { navigate("products"); setEditing(product); }} />}
      {tab === "products" && <>
        {editing !== undefined && <ProductEditor key={editing?.id || "new"} product={editing} categories={categories} close={() => setEditing(undefined)} saved={saveProduct} deleted={deleteProductFromList} />}
        <Catalog products={products} edit={(product) => { setNotice(""); setError(""); setEditing(product); }}
          onBatchDone={async (message, batchError) => {
            await reload();
            if (message) setNotice(message);
            if (batchError) setError(batchError);
            router.refresh();
          }} />
      </>}
      {tab === "banners" && <BannerPanel products={products} saved={() => router.refresh()} />}
      {tab === "import" && <ImportPanel imported={reload} addProduct={() => { navigate("products"); setEditing(null); }} showCatalog={() => navigate("products")} />}
      {tab === "discounts" && <DiscountPanel categories={categories} saved={() => router.refresh()} />}
      {tab === "orders" && <CodOrderPanel orders={orders}
        updated={(order) => setOrders((current) => current.map((item) => (item.id === order.id ? order : item)))}
        deleted={(id) => setOrders((current) => current.filter((item) => item.id !== id))} />}
    </main>
  </div>;
}

function Overview({ products, orders, navigate, openProduct }: { products: Product[]; orders: CodOrder[]; navigate: (tab: Tab) => void; openProduct: (product: Product) => void }) {
  const drafts = products.filter((product) => product.status === "draft");
  const metrics = [
    { name: "Published products", value: products.filter((product) => product.status === "published").length, tab: "products", icon: Boxes },
    { name: "Drafts to review", value: drafts.length, tab: "products", icon: FileUp },
    { name: "Orders in process", value: orders.filter((order) => normalizeOrderStatus(order.status) === "in_process").length, tab: "orders", icon: ShoppingBag },
    { name: "Markaz products", value: products.filter((product) => product.source === "markaz").length, tab: "import", icon: Package },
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

function Catalog({ products, edit, onBatchDone }: {
  products: Product[];
  edit: (product: Product | null) => void;
  onBatchDone: (notice: string, error: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [busyAction, setBusyAction] = useState<"publish" | "draft" | "delete" | null>(null);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((item) => (!filter || item.status === filter) &&
      (!source || (source === "markaz" ? item.source === "markaz" : item.source !== "markaz")) && (!query ||
      [item.name, item.slug, item.category, ...item.variants.flatMap((variant) => [variant.sku, variant.sourceSku || ""])].some((part) => part.toLowerCase().includes(query))));
  }, [filter, source, products, search]);

  const selectedIds = useMemo(() => selected.filter((id) => visible.some((item) => item.id === id)), [selected, visible]);
  const allVisibleSelected = visible.length > 0 && selectedIds.length === Math.min(visible.length, 50);

  function toggleOne(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleAllVisible() {
    setSelected(allVisibleSelected ? [] : visible.slice(0, 50).map((item) => item.id));
  }

  async function runBatch(action: "publish" | "draft" | "delete") {
    if (!selectedIds.length || busyAction) return;
    if (action === "delete" && !window.confirm(`Delete ${selectedIds.length} selected ${selectedIds.length === 1 ? "product" : "products"} permanently?`)) {
      return;
    }
    setBusyAction(action);
    try {
      const result = await managerApi<{ count: number; published: string[]; failed: Array<{ name: string; error: string }> }>("/api/admin/products/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids: selectedIds }),
      });
      setSelected([]);
      let notice = "";
      let error = "";
      if (action === "publish") {
        notice = result.published.length ? `Published ${result.published.length} ${result.published.length === 1 ? "product" : "products"} to the store.` : "";
        error = result.failed.length ? `Could not publish: ${result.failed.map((entry) => `${entry.name} (${entry.error})`).join("; ")}` : "";
      } else if (action === "draft") {
        notice = result.count ? `Moved ${result.count} ${result.count === 1 ? "product" : "products"} back to draft.` : "Selected products are already drafts.";
      } else {
        notice = `Deleted ${result.count} ${result.count === 1 ? "product" : "products"}.`;
      }
      await onBatchDone(notice, error);
    } catch (failure) {
      await onBatchDone("", errorText(failure));
    } finally {
      setBusyAction(null);
    }
  }

  return <section className="hz-manager-card">
    <div className="hz-card-heading"><div><h2>Product catalog</h2><p>Select products to publish, move back to draft (unpublish), or delete.</p></div>
      <div className="hz-catalog-actions">
        {selectedIds.length > 0 && <>
          <button type="button" className="hz-btn hz-primary" disabled={busyAction !== null} onClick={() => void runBatch("publish")}>
            <CheckCheck size={17} aria-hidden="true" /> {busyAction === "publish" ? "Publishing…" : `Publish (${selectedIds.length})`}
          </button>
          <button type="button" className="hz-btn" disabled={busyAction !== null} onClick={() => void runBatch("draft")}>
            <Undo2 size={17} aria-hidden="true" /> {busyAction === "draft" ? "Updating…" : "Set draft"}
          </button>
          <button type="button" className="hz-btn hz-danger" disabled={busyAction !== null} onClick={() => void runBatch("delete")}>
            <Trash2 size={17} aria-hidden="true" /> {busyAction === "delete" ? "Deleting…" : "Delete"}
          </button>
        </>}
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
        <th className="hz-check-col"><input type="checkbox" aria-label="Select all visible products" checked={allVisibleSelected} onChange={toggleAllVisible} /></th>
        <th>Product</th><th>Starting price</th><th>Stock</th><th>Status</th><th><span className="hz-sr">Action</span></th></tr></thead>
        <tbody>{visible.map((item) => {
          const prices = item.variants.map((variant) => variant.price);
          return <tr key={item.id}>
            <td className="hz-check-col"><input type="checkbox" aria-label={`Select ${item.name}`} checked={selectedIds.includes(item.id)} onChange={() => toggleOne(item.id)} /></td>
            <td><div className="hz-catalog-product"><div className="hz-catalog-thumbnail">{item.images[0] ? <img src={item.images[0]} width={44} height={44} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Package size={20} aria-hidden="true" />}</div>
              <div><strong>{item.name}</strong><small>{item.category} · {item.source === "markaz" ? "Markaz" : "My product"}</small></div></div></td>
            <td>{prices.length ? formatPkr(Math.min(...prices)) : "—"}</td><td>{item.variants.reduce((count, variant) => count + variant.stock, 0)}</td>
            <td><Status value={item.status} /></td><td><button type="button" className="hz-btn hz-small" onClick={() => edit(item)}>Edit</button></td>
          </tr>;
        })}</tbody>
      </table></div>}
  </section>;
}
