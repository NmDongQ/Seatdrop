import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import type { MenuItem, Order, ParsedOrderPayload } from "../../../packages/shared/types.js";
import { readJson, sendJson } from "./http-utils.js";

const menu: MenuItem[] = [
  { id: "coke_350", name: "Coca-Cola 350ml", price: 60, store_id: "vendor_a", aliases: ["콜라", "coke", "코카콜라"] },
  { id: "samosa", name: "Samosa", price: 40, store_id: "vendor_b", aliases: ["사모사", "samosa"] },
  { id: "water", name: "Water Bottle", price: 30, store_id: "vendor_a", aliases: ["물", "water", "bottle water"] },
  { id: "nachos", name: "Nachos", price: 90, store_id: "vendor_c", aliases: ["나초", "nachos"] },
  { id: "veg_burger", name: "Veg Burger", price: 120, store_id: "vendor_c", aliases: ["버거", "veg burger", "burger"] }
];

const orders: Order[] = [];

function resolveStoreId(order: ParsedOrderPayload): string {
  const first = order.items[0];
  return menu.find((item) => item.name === first?.name)?.store_id ?? "unassigned";
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (req.method === "GET" && url.pathname === "/health") {
    sendJson(res, 200, { ok: true, service: "core-stub" });
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/menu") {
    sendJson(res, 200, menu);
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/orders") {
    const payload = (await readJson(req)) as ParsedOrderPayload;
    const now = new Date().toISOString();
    const order: Order = {
      ...payload,
      order_id: randomUUID(),
      store_id: resolveStoreId(payload),
      status: "pending",
      created_at: now,
      updated_at: now
    };
    orders.push(order);
    console.log("Core stub received order", JSON.stringify(order, null, 2));
    sendJson(res, 200, order);
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/orders") {
    sendJson(res, 200, orders);
    return;
  }
  sendJson(res, 404, { error: "not_found" });
});

server.listen(4000, () => {
  console.log("Core stub listening on http://localhost:4000");
});
