import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { MenuItem, Order, OrderStatus, Seat, OrderItem } from "../../../packages/shared/types.js";
import { DEFAULT_MENU } from "./default-menu.js";
import type { OrderFilters, OrderRepository } from "./repository.js";

interface OrderRow {
  order_id: string;
  customer_phone: string;
  seat_json: string;
  items_json: string;
  store_id: string;
  status: OrderStatus;
  parse_confidence: number;
  needs_clarification: number;
  clarification_reason: string | null;
  raw_message: string;
  created_at: string;
  updated_at: string;
}

interface MenuRow {
  id: string;
  name: string;
  price: number;
  store_id: string;
  aliases_json: string;
}

function sqliteFilename(databaseUrl: string): string {
  const value = databaseUrl.startsWith("sqlite:") ? databaseUrl.slice("sqlite:".length) : databaseUrl;
  if (value === ":memory:") return value;
  const filename = isAbsolute(value) ? value : resolve(process.cwd(), value);
  mkdirSync(dirname(filename), { recursive: true });
  return filename;
}

function toOrder(row: OrderRow): Order {
  return {
    order_id: row.order_id,
    customer_phone: row.customer_phone,
    seat: JSON.parse(row.seat_json) as Seat,
    items: JSON.parse(row.items_json) as OrderItem[],
    store_id: row.store_id,
    status: row.status,
    parse_confidence: row.parse_confidence,
    needs_clarification: row.needs_clarification === 1,
    clarification_reason: row.clarification_reason,
    raw_message: row.raw_message,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function toMenuItem(row: MenuRow): MenuItem {
  return {
    id: row.id,
    name: row.name,
    price: row.price,
    store_id: row.store_id,
    aliases: JSON.parse(row.aliases_json) as string[],
  };
}

export class SqliteOrderRepository implements OrderRepository {
  private readonly db: DatabaseSync;

  constructor(databaseUrl: string) {
    this.db = new DatabaseSync(sqliteFilename(databaseUrl));
  }

  initialize(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS menu_items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        price INTEGER NOT NULL CHECK (price >= 0),
        store_id TEXT NOT NULL,
        aliases_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS orders (
        order_id TEXT PRIMARY KEY,
        idempotency_key TEXT,
        customer_phone TEXT NOT NULL,
        seat_json TEXT NOT NULL,
        items_json TEXT NOT NULL,
        store_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','accepted','preparing','ready','completed','rejected')),
        parse_confidence REAL NOT NULL CHECK (parse_confidence >= 0 AND parse_confidence <= 1),
        needs_clarification INTEGER NOT NULL CHECK (needs_clarification IN (0,1)),
        clarification_reason TEXT,
        raw_message TEXT NOT NULL,
        calculated_total INTEGER NOT NULL CHECK (calculated_total >= 0),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_orders_store_status_created
        ON orders(store_id, status, created_at DESC);
    `);

    const orderColumns = this.db.prepare("PRAGMA table_info(orders)").all() as Array<{ name: string }>;
    if (!orderColumns.some((column) => column.name === "idempotency_key")) {
      this.db.exec("ALTER TABLE orders ADD COLUMN idempotency_key TEXT");
    }
    this.db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key
        ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL;
    `);

    const upsertMenu = this.db.prepare(`
      INSERT INTO menu_items (id, name, price, store_id, aliases_json)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        price = excluded.price,
        store_id = excluded.store_id,
        aliases_json = excluded.aliases_json
    `);
    for (const item of DEFAULT_MENU) {
      upsertMenu.run(item.id, item.name, item.price, item.store_id, JSON.stringify(item.aliases));
    }
  }

  createOrder(order: Order, calculatedTotal: number, idempotencyKey?: string): Order {
    this.db.prepare(`
      INSERT INTO orders (
        order_id, idempotency_key, customer_phone, seat_json, items_json, store_id, status,
        parse_confidence, needs_clarification, clarification_reason, raw_message,
        calculated_total, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.order_id,
      idempotencyKey ?? null,
      order.customer_phone,
      JSON.stringify(order.seat),
      JSON.stringify(order.items),
      order.store_id,
      order.status,
      order.parse_confidence,
      order.needs_clarification ? 1 : 0,
      order.clarification_reason,
      order.raw_message,
      calculatedTotal,
      order.created_at,
      order.updated_at,
    );
    return order;
  }

  getOrder(orderId: string): Order | null {
    const row = this.db.prepare("SELECT * FROM orders WHERE order_id = ?").get(orderId) as
      | OrderRow
      | undefined;
    return row ? toOrder(row) : null;
  }

  getOrderByIdempotencyKey(idempotencyKey: string): Order | null {
    const row = this.db.prepare("SELECT * FROM orders WHERE idempotency_key = ?").get(idempotencyKey) as
      | OrderRow
      | undefined;
    return row ? toOrder(row) : null;
  }

  listOrders(filters: OrderFilters): Order[] {
    const conditions: string[] = [];
    const values: string[] = [];
    if (filters.storeId) {
      conditions.push("store_id = ?");
      values.push(filters.storeId);
    }
    if (filters.status) {
      conditions.push("status = ?");
      values.push(filters.status);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM orders ${where} ORDER BY created_at DESC`)
      .all(...values) as unknown as OrderRow[];
    return rows.map(toOrder);
  }

  updateOrderStatus(
    orderId: string,
    expectedStatus: OrderStatus,
    nextStatus: OrderStatus,
    updatedAt: string,
  ): Order | null {
    const result = this.db.prepare(`
      UPDATE orders SET status = ?, updated_at = ?
      WHERE order_id = ? AND status = ?
    `).run(nextStatus, updatedAt, orderId, expectedStatus);
    if (result.changes !== 1) return null;
    return this.getOrder(orderId);
  }

  listMenu(): MenuItem[] {
    const rows = this.db.prepare("SELECT * FROM menu_items ORDER BY store_id, name").all() as unknown as MenuRow[];
    return rows.map(toMenuItem);
  }

  close(): void {
    this.db.close();
  }
}
