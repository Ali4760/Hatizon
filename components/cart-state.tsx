"use client";

import { Check, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import "./cart-controls.css";

export type CartItem = {
  sku: string;
  name: string;
  variant?: string;
  image?: string;
  unitPrice: number;
};

export type CartLine = CartItem & { quantity: number };
export type CartSelection = { sku: string; quantity: number }[];

type CartContextValue = {
  lines: CartLine[];
  ready: boolean;
  count: number;
  addItem: (item: CartItem, quantity?: number) => boolean;
  setQuantity: (sku: string, quantity: number) => void;
  removeItem: (sku: string) => void;
  removePurchasedItems: (items: CartSelection) => void;
};

const STORAGE_KEY = "haziton-cart-v1";
export const CART_QUANTITY_LIMIT = 20;
const CartContext = createContext<CartContextValue | null>(null);

function decodeLines(raw: string | null): CartLine[] {
  if (!raw) return [];

  try {
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values)) return [];

    const seen = new Set<string>();
    return values.filter((line): line is CartLine => {
      if (!line || typeof line !== "object") return false;
      if (typeof line.sku !== "string" || !line.sku || seen.has(line.sku) || typeof line.name !== "string") return false;
      if (line.variant !== undefined && typeof line.variant !== "string") return false;
      if (line.image !== undefined && typeof line.image !== "string") return false;
      if (!Number.isSafeInteger(line.unitPrice) || line.unitPrice < 0) return false;
      if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > CART_QUANTITY_LIMIT) return false;

      seen.add(line.sku);
      return true;
    });
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const latestLines = useRef<CartLine[]>([]);

  useEffect(() => {
    function load(raw: string | null) {
      const next = decodeLines(raw);
      latestLines.current = next;
      setLines(next);
    }

    try {
      load(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      // Keep the cart usable for this visit when storage is blocked.
    }
    setReady(true);

    function sync(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) load(event.newValue);
    }

    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function save(next: CartLine[]) {
    latestLines.current = next;
    setLines(next);

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The in-memory cart still works for the current visit.
    }
  }

  function addItem(item: CartItem, quantity = 1) {
    if (!ready || !Number.isSafeInteger(quantity) || quantity < 1) return false;

    const existing = latestLines.current.find((line) => line.sku === item.sku);
    const nextQuantity = (existing?.quantity ?? 0) + quantity;
    if (nextQuantity > CART_QUANTITY_LIMIT) return false;

    const nextLine = { ...item, quantity: nextQuantity };
    save(existing
      ? latestLines.current.map((line) => line.sku === item.sku ? nextLine : line)
      : [...latestLines.current, nextLine]);
    return true;
  }

  function setQuantity(sku: string, quantity: number) {
    if (!ready || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > CART_QUANTITY_LIMIT) return;
    save(latestLines.current.map((line) => line.sku === sku ? { ...line, quantity } : line));
  }

  function removeItem(sku: string) {
    if (ready) save(latestLines.current.filter((line) => line.sku !== sku));
  }

  function removePurchasedItems(items: CartSelection) {
    if (!ready) return;
    const purchased = new Map(items.map(({ sku, quantity }) => [sku, quantity]));
    save(latestLines.current.map((line) => ({
      ...line,
      quantity: line.quantity - (purchased.get(line.sku) ?? 0),
    })).filter((line) => line.quantity > 0));
  }

  return (
    <CartContext.Provider value={{
      lines,
      ready,
      count: lines.reduce((total, line) => total + line.quantity, 0),
      addItem,
      setQuantity,
      removeItem,
      removePurchasedItems,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("The storefront must be wrapped in CartProvider.");
  return cart;
}

export function CartBadge({ className }: { className?: string }) {
  const { count } = useCart();

  return (
    <Link href="/cart" className={["cart-badge", className].filter(Boolean).join(" ")} aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}>
      <ShoppingBag size={20} aria-hidden="true" />
      {count > 0 && <span aria-hidden="true">{count}</span>}
    </Link>
  );
}

type AddToCartButtonProps = {
  item: CartItem;
  disabled?: boolean;
  className?: string;
  quantity?: number;
  iconOnly?: boolean;
  children?: ReactNode;
};

export function BuyNowButton({ item, disabled, className, quantity = 1 }: AddToCartButtonProps) {
  const router = useRouter();
  const { addItem, lines, ready } = useCart();
  const [opening, startOpening] = useTransition();
  return <button type="button" className={className || "store-button store-button-primary"} disabled={disabled || opening || !ready}
    aria-label={`Buy now: ${item.name}`} onClick={() => {
      if (!lines.some((line) => line.sku === item.sku)) addItem(item, quantity);
      startOpening(() => router.push("/cart"));
    }}>{opening ? "Opening cart…" : "Buy now"}</button>;
}

export function AddToCartButton({ item, disabled, className, quantity = 1, iconOnly, children }: AddToCartButtonProps) {
  const { addItem, lines, ready } = useCart();
  const [addedSku, setAddedSku] = useState<string>();
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inCart = lines.find((line) => line.sku === item.sku)?.quantity ?? 0;
  const limitReached = inCart + quantity > CART_QUANTITY_LIMIT;
  const added = addedSku === item.sku;
  const label = disabled ? "Sold out" : limitReached ? "Cart limit reached" : added ? "Added to cart" : "Add to cart";

  useEffect(() => () => clearTimeout(timeoutRef.current), []);

  function add() {
    if (!addItem(item, quantity)) return;
    clearTimeout(timeoutRef.current);
    setAddedSku(item.sku);
    timeoutRef.current = setTimeout(() => setAddedSku(undefined), 1500);
  }

  return (
    <button
      type="button"
      className={className ?? "cart-add-button"}
      onClick={add}
      disabled={disabled || limitReached || !ready}
      aria-label={`${label}: ${item.name}`}
      title={iconOnly ? label : undefined}
    >
      {added ? <Check size={18} aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
      <span className={iconOnly ? "cart-visually-hidden" : undefined} aria-live="polite">
        {disabled || limitReached || added ? label : children ?? label}
      </span>
    </button>
  );
}
