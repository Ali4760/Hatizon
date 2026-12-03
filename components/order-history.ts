export interface SavedLocalOrder {
  reference: string;
  token: string;
  total: number;
  createdAt: string;
}

export interface SavedGuestSession {
  token: string;
  name: string;
  phone: string;
}

const STORAGE_KEY = "hatizon-orders-v1";
const GUEST_STORAGE_KEY = "hatizon-guest-session-v1";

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
    // Orders remain accessible via Reference + Mobile Number lookup when storage is blocked.
  }
}

export function readGuestSession(): SavedGuestSession | null {
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as SavedGuestSession).token === "string" &&
      typeof (parsed as SavedGuestSession).name === "string" &&
      typeof (parsed as SavedGuestSession).phone === "string"
    ) {
      return parsed as SavedGuestSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGuestSession(session: SavedGuestSession) {
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // HttpOnly cookie continues to identify this anonymous customer session.
  }
}

export function invalidInputClass(hasError: boolean, shakeTick: number): string {
  if (!hasError) return "";
  return shakeTick % 2 === 0 ? "commerce-input-invalid commerce-shake-a" : "commerce-input-invalid commerce-shake-b";
}
