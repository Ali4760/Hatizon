"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CartProvider } from "./cart-state";

export function StoreFrame({ children, header, footer }: { children: ReactNode; header: ReactNode; footer: ReactNode }) {
  const path = usePathname();
  if (path === "/manage" || path.startsWith("/manage/")) return children;

  return (
    <CartProvider>
      <a className="skip-link" href="#store-content">Skip to content</a>
      {header}
      <div id="store-content" className="store-content">{children}</div>
      {footer}
    </CartProvider>
  );
}
