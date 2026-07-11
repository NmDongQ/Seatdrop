import { appendFile, readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { MenuItem, Order, ParsedOrderPayload } from "../../../packages/shared/types.js";

const DEFAULT_MENU: MenuItem[] = [
  { id: "coke_350", name: "Coca-Cola 350ml", price: 60, store_id: "vendor_a", aliases: ["콜라", "coke", "코카콜라"] },
  { id: "samosa", name: "Samosa", price: 40, store_id: "vendor_b", aliases: ["사모사", "samosa"] },
  { id: "water", name: "Water Bottle", price: 30, store_id: "vendor_a", aliases: ["물", "water", "bottle water"] },
  { id: "nachos", name: "Nachos", price: 90, store_id: "vendor_c", aliases: ["나초", "nacho", "nachos"] },
  { id: "veg_burger", name: "Veg Burger", price: 120, store_id: "vendor_c", aliases: ["버거", "veg burger", "burger"] }
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {})
    }
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Core request failed ${response.status}: ${body}`);
  }
  return response.json() as Promise<T>;
}

function resolveStoreId(order: ParsedOrderPayload): string {
  const first = order.items[0];
  return DEFAULT_MENU.find((item) => item.name === first?.name)?.store_id ?? "unassigned";
}

export class CoreClient {
  private readonly memoryOrders: Order[] = [];

  constructor(
    private readonly coreUrl: string,
    private readonly queueFile: string
  ) {}

  private get usesMemoryCore(): boolean {
    return this.coreUrl === "memory";
  }

  async fetchMenu(): Promise<MenuItem[]> {
    if (this.usesMemoryCore) {
      return DEFAULT_MENU;
    }
    try {
      return await requestJson<MenuItem[]>(`${this.coreUrl}/api/menu`);
    } catch (error) {
      console.warn(`Using local menu fallback: ${(error as Error).message}`);
      return DEFAULT_MENU;
    }
  }

  async postOrder(order: ParsedOrderPayload): Promise<Order | null> {
    if (this.usesMemoryCore) {
      const now = new Date().toISOString();
      const savedOrder: Order = {
        ...order,
        order_id: randomUUID(),
        store_id: resolveStoreId(order),
        status: "pending",
        created_at: now,
        updated_at: now
      };
      this.memoryOrders.push(savedOrder);
      return savedOrder;
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await requestJson<Order>(`${this.coreUrl}/api/orders`, {
          method: "POST",
          body: JSON.stringify(order)
        });
      } catch (error) {
        if (attempt === 2) {
          await this.enqueue(order);
          console.error(`Queued order after failed Core POST: ${(error as Error).message}`);
          return null;
        }
        await sleep(250 * 2 ** attempt);
      }
    }
    return null;
  }

  async listOrders(): Promise<Order[]> {
    if (this.usesMemoryCore) {
      return this.memoryOrders;
    }
    return requestJson<Order[]>(`${this.coreUrl}/api/orders`);
  }

  async enqueue(order: ParsedOrderPayload): Promise<void> {
    await appendFile(this.queueFile, `${JSON.stringify(order)}\n`, "utf8");
  }

  async flushQueue(): Promise<number> {
    if (this.usesMemoryCore) {
      return 0;
    }
    let raw = "";
    try {
      raw = await readFile(this.queueFile, "utf8");
    } catch {
      return 0;
    }
    const lines = raw.split("\n").filter(Boolean);
    if (!lines.length) {
      return 0;
    }
    const remaining: ParsedOrderPayload[] = [];
    let sent = 0;
    for (const line of lines) {
      const order = JSON.parse(line) as ParsedOrderPayload;
      try {
        await requestJson<Order>(`${this.coreUrl}/api/orders`, {
          method: "POST",
          body: JSON.stringify(order)
        });
        sent += 1;
      } catch {
        remaining.push(order);
      }
    }
    const tempFile = `${this.queueFile}.tmp`;
    await writeFile(tempFile, remaining.map((order) => JSON.stringify(order)).join("\n"), "utf8");
    await rename(tempFile, this.queueFile);
    return sent;
  }
}
