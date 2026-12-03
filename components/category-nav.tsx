"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { gymCategories, gymCategoryName, shopLink, techCategories, techCategoryName } from "@/lib/storefront";

type MenuKey = "gym" | "tech" | null;

export function CategoryNav({ extraCategories = [] }: { extraCategories?: string[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState<MenuKey>(null);
  const navRef = useRef<HTMLElement>(null);

  const hideCategoryBar =
    pathname === "/cart" ||
    pathname.startsWith("/cart/") ||
    pathname === "/orders" ||
    pathname.startsWith("/orders/") ||
    pathname === "/track" ||
    pathname.startsWith("/track/");

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) setOpen(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  if (hideCategoryBar) return null;

  const techItems = [...techCategories.map(({ name }) => name), ...extraCategories];

  return (
    <nav ref={navRef} aria-label="Store categories" className="store-category-nav">
      <div className="store-container category-nav-inner">
        <Link href="/shop" className="nav-all" onClick={() => setOpen(null)}>Shop all</Link>

        <div className="nav-dropdown">
          <button
            type="button"
            className="nav-dropdown-trigger"
            aria-expanded={open === "gym"}
            onClick={() => setOpen((current) => (current === "gym" ? null : "gym"))}
          >
            {gymCategoryName} <ChevronDown size={15} aria-hidden="true" />
          </button>
          <div
            className="nav-dropdown-menu"
            role="menu"
            data-open={open === "gym" ? "true" : "false"}
            aria-hidden={open !== "gym"}
          >
            <Link href={shopLink(gymCategoryName)} className="nav-dropdown-all" role="menuitem" tabIndex={open === "gym" ? 0 : -1} onClick={() => setOpen(null)}>
              All {gymCategoryName}
            </Link>
            {gymCategories.map((category) => (
              <Link key={category.name} href={shopLink(category.name)} role="menuitem" tabIndex={open === "gym" ? 0 : -1} onClick={() => setOpen(null)}>
                {category.name}
              </Link>
            ))}
          </div>
        </div>

        <div className="nav-dropdown">
          <button
            type="button"
            className="nav-dropdown-trigger"
            aria-expanded={open === "tech"}
            onClick={() => setOpen((current) => (current === "tech" ? null : "tech"))}
          >
            {techCategoryName} <ChevronDown size={15} aria-hidden="true" />
          </button>
          <div
            className="nav-dropdown-menu nav-dropdown-menu-right"
            role="menu"
            data-open={open === "tech" ? "true" : "false"}
            aria-hidden={open !== "tech"}
          >
            <Link href={shopLink(techCategoryName)} className="nav-dropdown-all" role="menuitem" tabIndex={open === "tech" ? 0 : -1} onClick={() => setOpen(null)}>
              All {techCategoryName}
            </Link>
            {techItems.map((name) => (
              <Link key={name} href={shopLink(name)} role="menuitem" tabIndex={open === "tech" ? 0 : -1} onClick={() => setOpen(null)}>
                {name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
}
