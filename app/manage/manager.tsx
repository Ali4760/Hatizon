"use client";

import { Boxes, CircleDollarSign, FileUp, LayoutDashboard, LogOut, Package, Plus, RefreshCw, Search, ShoppingBag, Store, Tags } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatPkr, type AdminOrder, type Product } from "@/lib/commerce";
import { Brand } from "@/components/brand";
import { ImportPanel } from "./import-panel";
import { errorText, managerApi } from "./manager-api";
import { OrderPanel, Status } from "./order-panel";
import { ProductEditor } from "./product-editor";
import { DiscountPanel } from "./discount-panel";
import { shopCategories } from "@/lib/storefront";

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "products", label: "Products", icon: Boxes },
  { id: "import", label: "Import products", icon: FileUp },
  { id: "discounts", label: "Discounts", icon: Tags },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "payments", label: "Payments", icon: CircleDollarSign },
] as const;

type Tab = (typeof tabs)[number]["id"];

export function Manager({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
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
        managerApi<{ products: Product[] }>("/api/admin/products"), managerApi<{ orders: AdminOrder[] }>("/api/admin/orders"),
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
    setEditing(undefined);
  }

  function saveProduct(product: Product) {
    setProducts((current) => [product, ...current.filter((item) => item.id !== product.id)]);
    setEditing(undefined);
    setNotice(`${product.name} saved.`);
    router.refresh();
  }

  function updateOrder(order: AdminOrder) {
    setOrders((current) => current.map((item) => item.id === order.id ? order : item));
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
      {tab === "overview" && <Overview products={products} orders={orders} navigate={navigate} />}
      {tab === "products" && <>
        {editing !== undefined && <ProductEditor key={editing?.id || "new"} product={editing} categories={categories} close={() => setEditing(undefined)} saved={saveProduct} />}
        <Catalog products={products} edit={(product) => { setNotice(""); setEditing(product); }} />
      </>}
      {tab === "import" && <ImportPanel imported={reload} addProduct={() => { navigate("products"); setEditing(null); }} showCatalog={() => navigate("products")} />}
      {tab === "discounts" && <DiscountPanel categories={categories} saved={() => router.refresh()} />}
      {(tab === "orders" || tab === "payments") && <OrderPanel key={tab} orders={orders} paymentOnly={tab === "payments"} updated={updateOrder} />}
    </main>
  </div>;
}

function Overview({ products, orders, navigate }: { products: Product[]; orders: AdminOrder[]; navigate: (tab: Tab) => void }) {
  const metrics = [
    { name: "Published products", value: products.filter((product) => product.status === "published").length, tab: "products", icon: Boxes },
    { name: "Drafts to review", value: products.filter((product) => product.status === "draft").length, tab: "products", icon: FileUp },
    { name: "Orders to fulfill", value: orders.filter((order) => order.paymentStatus === "paid" &&
      ["unfulfilled", "packing"].includes(order.shipmentStatus)).length, tab: "orders", icon: ShoppingBag },
    { name: "Payments pending", value: orders.filter((order) => order.paymentStatus === "pending").length, tab: "payments", icon: CircleDollarSign },
  ] as const;
  return <>
    <div className="hz-metrics">{metrics.map(({ name, value, icon: Icon, tab }) => <button key={name} type="button" className="hz-metric" onClick={() => navigate(tab)}>
      <Icon size={21} aria-hidden="true" /><strong>{value}</strong><span>{name}</span>
    </button>)}</div>
    <section className="hz-manager-card">
      <div className="hz-card-heading"><div><h2>Recent orders</h2><p>Check order and payment status at a glance.</p></div>
        <button type="button" className="hz-btn" onClick={() => navigate("orders")}>All orders</button></div>
      {orders.length ? <div className="hz-table-scroll"><table className="hz-manager-table"><thead><tr><th>Order</th><th>Amount</th><th>Payment</th><th>Shipment</th></tr></thead>
        <tbody>{orders.slice(0, 5).map((order) => <tr key={order.id}>
          <td><strong>{order.reference}</strong><small>{order.customer.name}</small></td><td>{formatPkr(order.quote.total)}</td>
          <td><Status value={order.paymentStatus} /></td><td><Status value={order.shipmentStatus} /></td>
        </tr>)}</tbody>
      </table></div> : <div className="hz-manager-empty"><ShoppingBag size={30} aria-hidden="true" /><h3>No orders yet</h3><p>Orders appear here after customers complete checkout.</p></div>}
    </section>
  </>;
}

function Catalog({ products, edit }: { products: Product[]; edit: (product: Product | null) => void }) {
  const [filter, setFilter] = useState("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((item) => (!filter || item.status === filter) &&
      (!source || (source === "markaz" ? item.source === "markaz" : item.source !== "markaz")) && (!query ||
      [item.name, item.slug, item.category, ...item.variants.flatMap((variant) => [variant.sku, variant.sourceSku || ""])].some((part) => part.toLowerCase().includes(query))));
  }, [filter, source, products, search]);

  return <section className="hz-manager-card">
    <div className="hz-card-heading"><div><h2>Product catalog</h2><p>Manage your own products and Markaz listings. Publish ready drafts to display them in the store.</p></div>
      <button type="button" className="hz-btn hz-primary" onClick={() => edit(null)}><Plus size={18} aria-hidden="true" /> Add product</button></div>
    <div className="hz-catalog-search"><label className="hz-search-field"><Search size={18} aria-hidden="true" />
      <span className="hz-sr">Search products</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, category, or SKU" /></label>
      <select aria-label="Product source" value={source} onChange={(event) => setSource(event.target.value)}>
        <option value="">All products</option><option value="own">My products</option><option value="markaz">Markaz products</option>
      </select>
      <select aria-label="Listing status" value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option><option value="archived">Archived</option>
      </select></div>
    {visible.length === 0 ? <div className="hz-manager-empty"><Boxes size={30} aria-hidden="true" /><h3>No matching products</h3><p>Change the filters or add a listing.</p></div>
      : <div className="hz-table-scroll"><table className="hz-manager-table"><thead><tr><th>Product</th><th>Starting price</th><th>Stock</th><th>Status</th><th><span className="hz-sr">Action</span></th></tr></thead>
        <tbody>{visible.map((item) => {
          const prices = item.variants.map((variant) => variant.price);
          return <tr key={item.id}>
            <td><div className="hz-catalog-product"><div className="hz-catalog-thumbnail">{item.images[0] ? <img src={item.images[0]} width={44} height={44} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Package size={20} aria-hidden="true" />}</div>
              <div><strong>{item.name}</strong><small>{item.category} · {item.source === "markaz" ? "Markaz" : "My product"}</small></div></div></td>
            <td>{prices.length ? formatPkr(Math.min(...prices)) : "—"}</td><td>{item.variants.reduce((count, variant) => count + variant.stock, 0)}</td>
            <td><Status value={item.status} /></td><td><button type="button" className="hz-btn hz-small" onClick={() => edit(item)}>Edit</button></td>
          </tr>;
        })}</tbody>
      </table></div>}
  </section>;
}
