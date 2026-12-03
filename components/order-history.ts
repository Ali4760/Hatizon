export interface SavedLocalOrder {
  reference: string;
  token: string;
  total: number;
  createdAt: string;
}

const STORAGE_KEY = "hatizon-orders-v1";

export function readLocalOrders(): SavedLocalOrder[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is SavedLocalOrder =>
      Boolean(entry && typeof entry === "object" && typeof entry.reference === "string" && typeof entry.token === "string" && typeof entry.total === "number"),
    ).slice(0, 12);
  } catch {
    return [];
  }
}

export function saveLocalOrder(order: SavedLocalOrder) {
  try {
    const current = readLocalOrders().filter((entry) => entry.reference !== order.reference);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([order, ...current].slice(0, 12)));
  } catch {
    // Tracking still works by Reference + Mobile Number when storage is blocked.
  }
}
