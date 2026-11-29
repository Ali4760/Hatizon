"use client";

import { SlidersHorizontal, Search, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

interface ShopFiltersProps {
  query: string;
  selectedCategory: string;
  sort: string;
  inStock: boolean;
  categories: string[];
}

export function ShopFilters({ query, selectedCategory, sort, inStock, categories }: ShopFiltersProps) {
  const activeCount = (selectedCategory ? 1 : 0) + (sort ? 1 : 0) + (inStock ? 1 : 0);
  const [open, setOpen] = useState(false);

  return (
    <form className="catalog-toolbar-wrap" action="/shop" aria-label="Filter products">
      <div className="catalog-toolbar-bar">
        <label className="catalog-search-inline">
          <span className="sr-only">Search products</span>
          <Search size={18} aria-hidden="true" />
          <input name="q" type="search" maxLength={100} defaultValue={query} placeholder="Search name, feature, or model" />
        </label>
        <button type="submit" className="store-button store-button-primary catalog-search-submit">Search</button>
        <button
          type="button"
          className={`store-button store-button-quiet catalog-filter-toggle${open ? " active" : ""}`}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          <SlidersHorizontal size={17} aria-hidden="true" />
          <span>Filters{activeCount > 0 ? ` (${activeCount})` : ""}</span>
        </button>
      </div>

      {open && (
        <div className="catalog-filter-drawer">
          <label className="catalog-control">
            Category
            <select name="category" defaultValue={selectedCategory}>
              <option value="">All categories</option>
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="catalog-control">
            Sort
            <select name="sort" defaultValue={sort}>
              <option value="">Featured</option>
              <option value="price-low">Price low to high</option>
              <option value="price-high">Price high to low</option>
              <option value="name">Name A to Z</option>
            </select>
          </label>
          <label className="catalog-stock">
            <input type="checkbox" name="stock" value="1" defaultChecked={inStock} /> In stock only
          </label>
          <div className="catalog-filter-actions">
            <button className="store-button store-button-primary" type="submit">Apply filters</button>
            {(activeCount > 0 || query) && (
              <Link href="/shop" className="store-button store-button-quiet">
                <X size={16} aria-hidden="true" /> Clear
              </Link>
            )}
          </div>
        </div>
      )}

      {!open && (
        <>
          {selectedCategory && <input type="hidden" name="category" value={selectedCategory} />}
          {sort && <input type="hidden" name="sort" value={sort} />}
          {inStock && <input type="hidden" name="stock" value="1" />}
        </>
      )}
    </form>
  );
}
