import type { CreateOrderInput, MenuItem, Order } from "@shared/types";

const MENU_CACHE_KEY = "seatdrop-order-menu-v1";

interface CachedMenu {
  savedAt: string;
  items: MenuItem[];
}

export interface MenuResult {
  items: MenuItem[];
  source: "network" | "cache";
}

export class OrderApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "OrderApiError";
  }
}

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function isMenuItem(value: unknown): value is MenuItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.price === "number" &&
    typeof item.store_id === "string" &&
    Array.isArray(item.aliases)
  );
}

function readCachedMenu(): MenuItem[] | null {
  try {
    const cached = JSON.parse(localStorage.getItem(MENU_CACHE_KEY) ?? "null") as CachedMenu | null;
    return cached && Array.isArray(cached.items) && cached.items.every(isMenuItem) ? cached.items : null;
  } catch {
    return null;
  }
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: unknown };
    if (typeof payload.message === "string") return payload.message;
  } catch {
    // The fallback below is clearer than an HTML proxy error.
  }
  return `Request failed (${response.status})`;
}

export class OrderApi {
  private readonly baseUrl: string;

  constructor(coreUrl: string) {
    this.baseUrl = normalizeBaseUrl(coreUrl);
  }

  async menu(signal?: AbortSignal): Promise<MenuResult> {
    try {
      const response = await fetch(`${this.baseUrl}/api/menu`, {
        signal,
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new OrderApiError(await errorMessage(response), response.status);
      const items = (await response.json()) as unknown;
      if (!Array.isArray(items) || !items.every(isMenuItem)) {
        throw new OrderApiError("Menu response is invalid.");
      }
      try {
        localStorage.setItem(
          MENU_CACHE_KEY,
          JSON.stringify({ savedAt: new Date().toISOString(), items } satisfies CachedMenu),
        );
      } catch {
        // Ordering still works when storage is disabled or full.
      }
      return { items, source: "network" };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") throw error;
      const cached = readCachedMenu();
      if (cached) return { items: cached, source: "cache" };
      throw error;
    }
  }

  async createOrder(
    payload: CreateOrderInput,
    key: string,
    signal?: AbortSignal,
  ): Promise<Order> {
    const response = await fetch(`${this.baseUrl}/api/orders`, {
      method: "POST",
      signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new OrderApiError(await errorMessage(response), response.status);
    return (await response.json()) as Order;
  }
}
