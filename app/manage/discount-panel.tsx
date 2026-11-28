"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { PromotionSettings } from "@/lib/commerce";
import { errorText, managerApi } from "./manager-api";

type CategoryRule = { id: string; category: string; percent: number };

export function DiscountPanel({ categories, saved }: { categories: string[]; saved: () => void }) {
  const [sitePercent, setSitePercent] = useState(0);
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    managerApi<{ settings: PromotionSettings }>("/api/admin/promotions").then(({ settings }) => {
      if (!active) return;
      setSitePercent(settings.siteDiscountPercent);
      setRules(Object.entries(settings.categoryDiscounts).map(([category, percent]) => ({ id: crypto.randomUUID(), category, percent })));
      setLoaded(true);
    }).catch((failure) => { if (active) setError(errorText(failure)); });
    return () => { active = false; };
  }, []);

  function changeRule(id: string, fields: Partial<CategoryRule>) {
    setRules((current) => current.map((rule) => rule.id === id ? { ...rule, ...fields } : rule));
    setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (new Set(rules.map(({ category }) => category.trim().toLowerCase())).size !== rules.length) throw new Error("Choose each category once.");
      await managerApi("/api/admin/promotions", { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteDiscountPercent: sitePercent, categoryDiscounts: Object.fromEntries(rules.map(({ category, percent }) => [category, percent])) }) });
      setNotice("Discounts saved. New storefront prices and checkout quotes use these settings.");
      saved();
    } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }

  return <section className="hz-manager-card hz-discounts">
    <div className="hz-card-heading"><div><h2>Store discounts</h2><p>Offer a discount across the store or selected categories. Set a product's own discount in Products → Edit.</p></div></div>
    <p className="hz-manager-notice">The largest matching discount applies once. Discounts do not stack. Use a whole percentage from 0 to 99. Set 0 to turn an offer off.</p>
    {error && <p className="hz-manager-error" role="alert">{error}</p>}
    {notice && <p className="hz-manager-notice" role="status">{notice}</p>}
    {!loaded && !error && <p>Loading discount settings…</p>}
    <form className="hz-discount-form" onSubmit={(event) => void submit(event)}>
      <fieldset disabled={!loaded || busy}>
        <legend>Site-wide offer</legend>
        <label>Discount on all products (%)<input type="number" min="0" max="99" step="1" required value={sitePercent}
          onChange={(event) => { setSitePercent(Number(event.target.value)); setNotice(""); }} /></label>
      </fieldset>
      <fieldset disabled={!loaded || busy}>
        <legend>Category offers</legend>
        <p>Collection discounts also cover their subcategories, such as Audio within Tech & Accessories.</p>
        {rules.map((rule) => <div className="hz-category-discount" key={rule.id}>
          <label>Category<select aria-label="Category" required value={rule.category} onChange={(event) => changeRule(rule.id, { category: event.target.value })}>
            <option value="" disabled>Choose a category</option>
            {Array.from(new Set([...categories, rule.category].filter(Boolean))).map((category) => <option key={category}>{category}</option>)}
          </select></label>
          <label>Discount (%)<input type="number" min="0" max="99" step="1" required value={rule.percent}
            onChange={(event) => changeRule(rule.id, { percent: Number(event.target.value) })} /></label>
          <button type="button" className="hz-icon-btn" aria-label={`Remove discount for ${rule.category || "new category"}`}
            onClick={() => { setRules((current) => current.filter(({ id }) => id !== rule.id)); setNotice(""); }}><Trash2 size={18} aria-hidden="true" /></button>
        </div>)}
        <button type="button" className="hz-btn" disabled={rules.length >= 100} onClick={() => setRules((current) => [...current, { id: crypto.randomUUID(), category: "", percent: 0 }])}>
          <Plus size={18} aria-hidden="true" /> Add category discount
        </button>
      </fieldset>
      <div className="hz-form-actions"><button className="hz-btn hz-primary" disabled={!loaded || busy}>{busy ? "Saving…" : "Save discounts"}</button></div>
    </form>
  </section>;
}
