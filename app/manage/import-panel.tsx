"use client";

import { ExternalLink, FileSpreadsheet, Plus, Upload } from "lucide-react";
import { useState } from "react";
import { formatPkr } from "@/lib/commerce";
import { errorText, managerApi } from "./manager-api";

type Preview = { products: Array<{ name: string; variants: number; images: number; price: number }>;
  warnings: string[]; approvedImages: number; imageCount: number; rejectedUrls?: string[]; imageMode: "direct" | "download" };
type Report = { created: number; skipped: number; imagesUpdated: number; linkedImages: number; importedImages: number; missingImages: number; warnings: string[] };

export function ImportPanel({ imported, addProduct, showCatalog }: {
  imported: () => Promise<void>; addProduct: () => void; showCatalog: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const [error, setError] = useState("");

  function reset() {
    setPreview(null);
    setReport(null);
    setPermission(false);
    setError("");
  }

  async function submit(mode: "preview" | "import") {
    if (!file) return;
    setBusy(mode);
    setError("");
    const body = new FormData();
    body.set("file", file);
    body.set("source", "markaz");
    body.set("mode", mode);
    if (permission) body.set("permission", "yes");
    try {
      if (mode === "preview") {
        setPreview(await managerApi<Preview>("/api/admin/import", { method: "POST", body }));
      } else {
        const result = await managerApi<Report>("/api/admin/import", { method: "POST", body });
        setReport(result);
        setPreview(null);
        await imported();
      }
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(null);
    }
  }

  return <>
    <section className="hz-manager-card hz-own-products">
      <div><h2>Your own products</h2><p>Add your photos, product details, selling prices, and available stock. Save as a draft or publish a complete listing.</p></div>
      <button type="button" className="hz-btn" onClick={addProduct}><Plus size={18} aria-hidden="true" /> Add my product</button>
    </section>
    <div className="hz-manager-card hz-import-card">
      <div className="hz-card-heading">
        <div><h2>Import Markaz products</h2><p>Bring product details, photo links, variants, and your PKR selling prices into Hatizon together. Photos load directly from Markaz.</p></div>
        <a className="hz-btn" href="https://www.markaz.app/export-to-store" target="_blank" rel="noopener noreferrer"><ExternalLink size={17} aria-hidden="true" /> Open Markaz export</a>
      </div>
      <ol className="hz-markaz-steps"><li>Favourite products in Markaz, set your selling prices, and download an Excel or CSV export.</li>
        <li>Upload the file here, preview it, and create product drafts.</li>
        <li>Open each draft in Products, confirm its photos, availability, delivery, and warranty, then select Published and save.</li></ol>
      <p className="hz-manager-notice">Markaz exports are snapshots. A pasted product link cannot fetch a new listing automatically. Re-export when prices or availability change; existing Hatizon listings are preserved for review.</p>
      <div className="hz-import-fields">
        <label className="hz-file-control"><FileSpreadsheet size={26} aria-hidden="true" />
          <span><strong>Catalog file</strong><small>CSV or XLSX up to 2 MB</small></span>
          <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={busy !== null} onChange={(event) => { reset(); setFile(event.target.files?.item(0) || null); }} />
        </label>
        <button type="button" className="hz-btn hz-primary" disabled={!file || busy !== null} onClick={() => void submit("preview")}>
          <Upload size={18} aria-hidden="true" /> {busy === "preview" ? "Reading file…" : "Preview import"}
        </button>
      </div>
      {error && <p className="hz-manager-error" role="alert">{error}</p>}
      {report && <div className="hz-manager-notice" role="status">
        <strong>{report.created} drafts created</strong>. {report.skipped} existing products preserved. {report.linkedImages} Markaz photo links retained.
        {report.imagesUpdated > 0 && <p>Added photos to {report.imagesUpdated} existing listings with empty galleries. Saved prices and stock are preserved.</p>}
        {report.missingImages > 0 && <p>{report.missingImages} photo links need review. You can upload authorized photos on each draft.</p>}
        <button type="button" className="hz-btn" onClick={showCatalog}>Review products</button>
      </div>}
    </div>
    {preview && <div className="hz-manager-card hz-import-result">
      <div className="hz-card-heading"><div><h2>Import preview</h2><p>{preview.products.length} products ready for review</p></div></div>
      {preview.products.length > 0 ? <div className="hz-table-scroll"><table className="hz-manager-table">
        <thead><tr><th>Product</th><th>Variants</th><th>Photo links</th><th>First variant price</th></tr></thead>
        <tbody>{preview.products.map((product, index) => <tr key={`${product.name}-${index}`}><td>{product.name}</td>
          <td>{product.variants}</td><td>{product.images}</td><td>{formatPkr(product.price)}</td></tr>)}</tbody>
      </table></div> : <p>No valid products were found. Check the file and try again.</p>}
      {preview.warnings.length > 0 && <ul className="hz-import-warnings">{preview.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
      {preview.imageCount > 0 && <p className="hz-manager-notice">
        {preview.approvedImages} of {preview.imageCount} photo links can be displayed directly from Markaz. Product photos remain hosted by Markaz. Re-importing fills missing images on existing Markaz listings.
        {preview.rejectedUrls && preview.rejectedUrls.length > 0 && <> Skipped links: {preview.rejectedUrls.join(", ")}</>}
      </p>}
      <label className="hz-checkbox-label"><input type="checkbox" checked={permission} onChange={(event) => setPermission(event.target.checked)} />
        Hatizon has permission to use the supplier's product data and photos.</label>
      <div className="hz-form-actions"><button className="hz-btn hz-primary" disabled={!permission || !preview.products.length || busy !== null}
        onClick={() => void submit("import")}>{busy === "import" ? "Creating drafts…" : "Create product drafts"}</button></div>
    </div>}
  </>;
}
